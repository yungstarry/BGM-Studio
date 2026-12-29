/* Engine 4, the band engine: writes pop, hip-hop, dance, funk, folk, jazz, afro, latin and other groove-based music.
   A song is a form (verse, chorus, break) whose layers come and go, a hook that is written many times over and only the
   best version kept, a drummer who varies and fills, and a bass that follows the kick.
   Every random choice comes from a named stream, so the same track number always gives the same song. */
(function () {
  'use strict';
  const MG = window.MG;
  const { RNG, T } = MG;
  const { mod12 } = T;
  const OFFSET = 0.03;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, p) => a + (b - a) * p;

  // ------------------------------------------------------------------ instruments
  // Which sound plays each drum of a kit
  const KITS = {
    ac: { k: 'gkick', s: 'gsnare', c: 'clap', r: 'gxstick', h: 'ghat', o: 'gopen', d: 'gride', x: 'gcrash', t1: 'gtomh', t2: 'gtoml' },
    lo: { k: 'lkick', s: 'lsnare', c: 'clp', r: 'lxstick', h: 'lhat', o: 'lopen', d: 'lride', x: 'gcrash', t1: 'gtomh', t2: 'gtoml' },
    t8: { k: 'k8', s: 's8', c: 'clp', r: 'rm', h: 'h9', o: 'o9', d: 'gride', x: 'gcrash', t1: 'tm9', t2: 'tm9' },
    t9: { k: 'k9', s: 's9', c: 'clp', r: 'rm', h: 'h9', o: 'o9', d: 'gride', x: 'gcrash', t1: 'tm9', t2: 'tm9' },
    hard: { k: 'khd', s: 's9', c: 'clp', r: 'rm', h: 'h9', o: 'o9', d: 'gride', x: 'gcrash', t1: 'tm9', t2: 'tm9' },
    hs: { k: 'khs', s: 's9', c: 'clp', r: 'rm', h: 'h9', o: 'o9', d: 'gride', x: 'gcrash', t1: 'tm9', t2: 'tm9' },
    dn: { k: 'k9', s: 'sdn', c: 'clp', r: 'gxstick', h: 'ghat', o: 'gopen', d: 'gride', x: 'gcrash', t1: 'gtomh', t2: 'gtoml' },
    line: { k: 'k8s', s: 'snr', c: 'clap', r: 'gxstick', h: 'ghat', o: 'gopen', d: 'gride', x: 'gcrash', t1: 'tom', t2: 'giant' },
    trap: { k: 'k8s', s: 'str', c: 'clp', r: 'rm', h: 'h8', o: 'o9', d: 'gride', x: 'gcrash', t1: 'tm9', t2: 'tm9' },
  };
  /* Kits with weight, for songs since version 7: which sounds replace those above. u: a deep drum that sounds together with a recorded kick. */
  const HEAVY = {
    ac: { u: 0.8 }, lo: { u: 0.7, c: 'cpb' }, hard: { u: 0.75, s: 'snc', c: 'cpb', r: 'rmb', h: 'h7', o: 'o7' }, hs: { c: 'cpb', h: 'h7', o: 'o7' }, dn: { k: 'kpn', c: 'cpb' }, line: { k: 'kbm' },
    t8: { k: 'kbm', s: 'snb', c: 'cpb', r: 'rmb', h: 'h7', o: 'o7' }, t9: { k: 'kpn', s: 'snc', c: 'cpb', r: 'rmb', h: 'h7', o: 'o7' }, trap: { k: 'kpn', s: 'snc', c: 'cpb', r: 'rmb', o: 'o7' },
    afro: { k: 'kbm', s: 'snb', c: 'cpb', r: 'rmb', h: 'h7', o: 'o7' },
  };
  /* Since version 8 every style plays the drums of smooth R&B: a deep kick in the key of the song, a snare with a body, soft claps and dark hats.
     The rhythm is still that of the style. EDGE: what a style keeps of its own drums, laid thinly over them: [sound, how loud next to them]. */
  const SMOOTH = { k: 'kbm', s: 'snb', c: 'cpb', r: 'rmb', h: 'h7', o: 'o7' };
  const EDGE = { ac: { k: ['gkick', 0.3], s: ['gsnare', 0.45] }, lo: { k: ['lkick', 0.3], s: ['lsnare', 0.45] }, hard: { k: ['khd', 0.28] }, hs: { k: ['khs', 0.4] }, dn: { s: ['sdn', 0.3] }, line: { s: ['snr', 0.8] } };
  const MACHINE = { skick: ['kbm', 0.72], ssnr: ['snb', 0.52], shat: ['h7', 0.66] }; // the drum machine between the drums of an orchestra, as loud as it was
  const LAID = { groove: 8, bed: 10, soft: 10, pop: 6, tease: 6, dance: 3 }; // ms the snare of a style waits, if it does not say so itself
  const deepOf = (key) => { const m = 28 + mod12(key - 28); return m > 33 ? m - 5 : m; };
  const TUNED = new Set(['kbm', 'kpn', 'kun']), MANY = new Set(['kbm', 'kpn', 'kun', 'rmb', 'h7', 'skr']); // tuned to the song; with more than one take
  const PERCS = { td: 'tkd', sk: 'skr', sn: 'snp', sh: 'shk', tb: 'tambs', cg: 'congh', cl: 'congl', bh: 'bongh', cb: 'cowbell', ag: 'agoh', cj: 'cajb', cs: 'cajs', fr: 'frame', wd: 'wood', cv: 'claves', tr: 'tri', gu: 'guiro', sd: 'snr', bd: 'gran', tk: 'giant', tt: 'tom', an: 'anvil', cy: 'cym' };
  // Melody instruments: [sound, lowest, highest note, 1 = sustained sound]
  const WHO = {
    piano: ['c_piano', 67, 88], rho: ['g_rho', 64, 84], eg: ['g_eg', 60, 81], jg: ['g_jg', 58, 78], nyl: ['g_nyl', 59, 79], dg: ['g_dg', 57, 76], ag: ['g_ag', 60, 79],
    oca: ['g_oca', 71, 88, 1], flute: ['c_flute', 70, 90, 1], sax: ['c_sax', 53, 73, 1], tpt: ['c_tpt', 60, 79, 1], clar: ['c_clar', 60, 81, 1], bsn: ['c_bsn', 45, 64, 1], harm: ['c_harm', 62, 83, 1], horn: ['c_horn', 53, 70, 1],
    solo: ['c_solo', 65, 87, 1], vln: ['c_vln', 67, 88, 1], vc: ['c_vc', 50, 69, 1], acc: ['g_acc', 62, 83, 1], org: ['org', 62, 82, 1], slead: ['slead', 62, 83, 1], ssl: ['ssaw', 62, 83, 1],
    vibes: ['c_vibes', 62, 84], marimba: ['c_marimba', 62, 84], kal: ['g_kal', 65, 84], glock: ['g_glock', 79, 98], xylo: ['c_xylo', 77, 96], steel: ['g_steel', 60, 76], hang: ['g_hang', 57, 76],
    bell: ['sigp', 72, 90], pluck: ['pluck', 64, 85], dlead: ['dlead', 62, 83], rave: ['rave', 64, 84], acid: ['acid', 55, 76], vox: ['vox', 60, 78], chip: ['chip', 67, 90], cow: ['cow', 64, 80],
    oboe: ['c_oboe', 64, 83, 1], organ: ['c_organ', 60, 83, 1], choir: ['choir', 57, 77, 1], chime: ['c_chime', 72, 91], zither: ['c_zither', 57, 81],
  };
  WHO.sig = WHO.bell;
  const RING = { c_piano: 0.5, g_rho: 0.3, g_eg: 0.5, g_jg: 0.4, g_nyl: 0.6, g_dg: 0.15, g_ag: 0.5, c_vibes: 1.4, c_marimba: 0.6, g_kal: 1.6, g_glock: 1.8, g_steel: 0.8, g_hang: 2, sigp: 2, c_harp: 1.5, g_uke: 0.3, c_pizz: 0.5, c_xylo: 0.4, dlead: 0.1, rave: 0.1, acid: 0.06 };
  const SUS = new Set(['pad', 'choir', 'ssaw', 'org', 'reese', 'slead', 'c_vln', 'c_vla', 'c_vc', 'g_acc', 'c_horn', 'c_low', 'c_organ']);
  // where each chord instrument sits, and how many notes it plays
  const SEAT = { c_piano: [62, 4], g_rho: [60, 4], fme: [62, 4], g_eg: [62, 4], g_jg: [58, 4], pad: [58, 4], choir: [60, 3], ssaw: [62, 4], splk: [65, 4], rave: [62, 3], org: [62, 3], c_vibes: [66, 3], c_marimba: [67, 3], c_vln: [70, 2], c_vla: [58, 3], c_vc: [48, 1], c_stac: [64, 3], c_low: [46, 2],
    g_acc: [64, 3], c_pizz: [64, 3], g_glock: [82, 3], g_kal: [70, 3], g_hang: [62, 3], sigp: [72, 3], chip: [70, 3], seq: [66, 3], g_uke: [66, 4], g_nyl: [57, 4], g_ag: [57, 4], g_dg: [45, 3] };

  // ------------------------------------------------------------------ rhythm vocabulary
  const pat = (str) => [...str].map((c, s) => ({ s, v: c === 'x' ? 1 : c === 'o' ? 0.78 : c === 'g' ? 0.45 : 0 })).filter((h) => h.v);
  // Rhythms for hooks: one bar, "x" starts a note
  const FEEL = {
    pop: ['x.x.x..x..x.x...', 'x..x..x.x...x...', 'x...x.x.x..x....', '..x.x.x.x...x...', 'x.x...x.x.x.....', 'x..x..x...x.x...', 'x.....x.x.x.x...', 'x.x.x.x.x.......'],
    lazy: ['x.....x...x.....', '..x...x.....x...', 'x..x........x...', '......x.x.x.....', 'x.....x.....x.x.', '..x..x..x.......', 'x.........x.x...', '....x..x..x.....', 'x.x.x...........'],
    hip: ['x..x..x.....x...', 'x.....x..x..x...', '..x..x..x...x...', 'x...x..x..x.....', 'x..x..x..x..x...', 'x.....x.....x..x', 'x.x...x...x.....'],
    house: ['x..x..x...x.....', '..x..x....x..x..', 'x.....x..x..x...', '...x..x...x.....', 'x..x....x..x....', '..x...x...x.x...'],
    edm: ['x..x..x..x..x.x.', 'x..x..x.x..x..x.', 'x.x..x.x..x.x...', 'x...x..x..x.x...', 'x..x..x...x...x.', 'x.x.x..x..x..x..'],
    riff: ['x.xx.x.xx.x.x.x.', 'x..x..x..x..x.x.', 'x.x.xx.x.x.xx...', 'x.x.x.x.x.xxx.x.', 'x..xx..xx..x.x..', 'xx.x.xx.x.x.x...'],
    trop: ['x..x..x...x.x...', 'x..x..x.x..x..x.', '..x..x..x.x.x...', 'x..x...x..x.....', 'x.x..x..x..x....'],
    afro: ['x..x..x...x.x...', '..xx..x...x..x..', 'x..x...x..x.x...', '..x..x..x..x....', 'x.xx..x.x.......', '...x..x.x.x.....'],
    funk: ['x..x.x....x.x...', 'x.xx...x..x.....', '..x..xx...x.x...', 'x.....x.xx.x....', 'x..x..x.......xx'],
    swing: ['x.x.x...x.x.....', '..x.x.x.x...x...', 'x...x.x...x.x...', 'x.x...x.x.......', '....x.x.x.x.x...', 'x.....x.x.x.x.x.'],
    bounce: ['x.x.x.x.x...x...', 'x...x.x.x...x...', 'x.xxx.x.x...x...', 'x.x.x...x.x.x...', 'x..xx.x.x.x.....', 'x...x...x.x.x...'],
  };
  // How chords are struck; '-' in a name is only a label
  const COMP = {
    lazy: ['x.........x.....', 'x......o........|x.....o...x.....', 'x.....x.........', 'x..x............|x..x......o.....', '..x.......x.....|x.........x.....', 'x...............|x.......o..o....'],
    stab: ['...x..x...x..x..', '..x..x....x..x..', '..x...x...x...x.', 'x..x..x...x..x..|..x..x....x.....', '..x..x..x..x..x.', '...x..x....x....|...x..x...x..x..'],
    trop: ['x..x..x...x..x..', 'x..x..x.x..x..x.', '..x..x..x..x....', 'x..x..x...x.x...', 'x..x...x..x..x..|x..x..x...x.....'],
    push: ['x.....x.......x.', 'x..x..x...x.....', 'x.......x.....x.', 'x.....x.x.....x.', 'x...x..x..x.....'],
    pulse: ['x.o.x.o.x.o.x.o.', 'x.o.o.x.o.o.x.o.', 'x...x...x...x...'],
    off: ['..x...x...x...x.', '....x.......x...'],
    skank: ['....x.......x...', '....xo......xo..'],
    charl: ['x.....x.........', '......x...x.....|x.....x.........', '..x.....x.......|......x.....x...', 'x.....x.......x.|..x...x.........'],
    funk: ['x..x..x.....x...', '...x..x...x.....', 'x.....x..x.x....', '..x..x......x.x.'],
    four: ['o...x...o...x...'],
    edm: ['x..x..x...x..x..', 'x..x..x.x..x..x.', 'x.....x.....x...', 'x..x..x..x..x.x.', 'x...x..x..x.x...'],
    future: ['x.....x.........|x..x..x..x......', 'x..x..x.........', 'x.......x..x..x.|x..x............'],
    bossa: ['x..x...x..x..x..', '..x..x..x..x...x', 'x..x..x...x..x..'],
    mont: ['x.xx.x.xx.x.x.x.', 'x..x.xx.x.x.xx.x'],
    ska: ['..x...x...x...x.'],
  };
  // Riffs shared by the bass and the guitar or synth: x = accent (moves), g = the pedal note underneath, o = lighter note
  const RIFFS = {
    metal: ['x.ggx.ggx.ggx.x.', 'xgg.xgg.x.x.xgg.', 'x.ggx.x.x.ggx.x.', 'x.gggg.xx.gggg.x', 'x..x..x.x.gggggg', 'x.x.gggg.x.x.ggg'],
    bigbeat: ['x.o...x.x.o..x..', 'x..x..o.x.x.....', 'x.xx..o...x.o...', 'x...o.xx..o.x.x.', 'xx.o..x...x.x.o.', 'x.....x.x..x.x..'],
    acid: ['xgxxgxgxxgxxgxgx', 'xg.xg.xgx.gxg.xg', 'x.xgx.gxxg.xgxg.', 'xgxg.xgxgx.gxgxg', '.gxg.gxg.xxg.gxx'],
    cyber: ['x.gxg.x.gxg.x.gx', 'xg.xg.xgxg.xg.x.', 'x.g.xgx.x.g.xg.x', 'xggxggx.xggxggx.', 'x..gx..gx.x.xgxg'],
    long: ['x.....x...x.....', 'x.........x..x..', 'x...x.....x.....', 'x.......x..x..x.', 'x..x......x.....'],
    spy: ['x.o.x.o.x.o.x.o.', 'x.o.x.oox.o.x.o.', 'x.oox.o.x.oox.o.'],
  };
  const SPY = [[0, 0, 3, 0, 5, 0, 6, 5], [0, 3, 5, 6, 5, 3, 0, -2], [0, 0, 7, 6, 5, 5, 3, 0], [0, 0, 3, 5, 6, 6, 5, 3], [0, 7, 6, 5, 0, 3, 1, 0]];
  /** Two bars that belong together, plus another ending for every fourth bar. Steps are semitones above the chord's root. */
  function writeRiff(r, kind, mode) {
    const pool = { metal: mode === 'phrygian' ? [-2, 0, 1, 3, 5, 7, 8] : [-2, 0, 3, 5, 6, 7, 10], bigbeat: [-2, 0, 3, 5, 6, 7, 10, 12], acid: [0, 3, 7, 10, 12, 15], cyber: mode === 'phrygian' ? [0, 1, 3, 7, 12] : [0, 2, 3, 7, 10, 12], long: [-2, 0, 3, 5, 7], spy: [0] }[kind];
    const bar = (str, turn) => {
      if (kind === 'spy') { const d = r.pick(SPY); return pat(str.replace(/g/g, 'o')).map((h) => ({ s: h.s, v: h.v, deg: d[h.s >> 1], acc: h.s % 8 === 0 })); }
      let i = pool.indexOf(0), hit = 0;
      return [...str].map((c, st) => {
        if (c === '.') return null;
        if (c === 'g') return { s: st, v: 0.66, deg: kind === 'acid' && r.chance(0.3) ? 12 : 0, acc: false };
        const back = hit > 0 && !turn && r.chance(0.35);
        if (hit++) i = back ? pool.indexOf(0) : clamp(i + r.pick(turn ? [1, 1, 2, -1] : [1, 1, -1, 2, -2]), 0, pool.length - 1);
        return { s: st, v: c === 'x' ? 1 : 0.8, deg: pool[i], acc: c === 'x', slide: kind === 'acid' && r.chance(0.3) };
      }).filter(Boolean);
    };
    let best = null, bestS = -1e9;
    for (let c = 0; c < 24; c++) {
      const a = r.pick(RIFFS[kind]), b = r.chance(0.6) ? a : r.pick(RIFFS[kind]), one = bar(a), two = b === a ? one.map((x) => Object.assign({}, x)) : bar(b);
      const end = bar(b, true); // the last two moves of an ending climb or fall towards the next bar
      if (b === a) two.splice(-2, 2, ...bar(a, true).slice(-2));
      const all = one.concat(two), deg = all.map((x) => x.deg), home = deg.filter((x) => x === 0).length / deg.length;
      let q = -Math.abs(new Set(deg).size - (kind === 'metal' || kind === 'long' ? 3 : 4)) - Math.abs(home - (kind === 'metal' ? 0.65 : 0.45)) * 4 + r.float();
      for (let i = 1; i < deg.length; i++) if (Math.abs(deg[i] - deg[i - 1]) > 9 && kind !== 'acid') q -= 0.6;
      if (two[two.length - 1].deg !== 0) q += 0.8;
      if (q > bestS) { bestS = q; best = [one, two, one, end]; }
    }
    return best;
  }
  const STRUM = [[[0, 'D'], [6, 'D'], [8, 'U'], [12, 'D'], [14, 'U']], [[0, 'D'], [4, 'D'], [6, 'U'], [10, 'U'], [12, 'D'], [14, 'U']], [[0, 'D'], [3, 'U'], [6, 'D'], [8, 'D'], [11, 'U'], [14, 'U']], [[0, 'D'], [4, 'D'], [7, 'U'], [8, 'D'], [10, 'U'], [12, 'D'], [14, 'U']], [[0, 'D'], [6, 'U'], [8, 'D'], [10, 'U'], [14, 'U']]];
  const CHOP = ['x.gx.gx.g.x.gxg.', 'xgg.xgx.gg.xggx.', '..xg..x.ggx...xg', 'x.g.g.xgx.g.g.x.'];
  const PICK = [[0, 3, 2, 4, 1, 3, 2, 4], [0, 2, 3, 4, 1, 2, 3, 4], [0, 4, 2, 3, 1, 4, 3, 2], [0, 2, 4, 3, 1, 3, 4, 2]];
  const PICK16 = ['x..x..x.x..x..x.', 'x.x.xx.xx.x.xx.x', '..xx.x..xx.x.x..', 'x..xx.x..x.xx.x.'];
  const ARPS = [[0, 1, 2, 3, 2, 1], [0, 1, 2, 3], [0, 2, 1, 3], [3, 2, 1, 0], [0, 2, 3, 2], [0, 3, 1, 2, 3, 1], [0, 1, 3, 2, 3, 1, 2, 3]];

  // ------------------------------------------------------------------ helpers
  /** Frets on real strings: open chords low on the neck, small shapes higher up. */
  function fretted(strings, pcs, rootPc, from, pos, span) {
    const out = [];
    let root = false;
    strings.forEach((open, i) => {
      if (i < from) return;
      for (let f = pos === 0 ? 0 : pos; f <= pos + span; f++) {
        const m = open + f;
        if (!pcs.includes(mod12(m))) continue;
        if (from === 0 && !root && mod12(m) !== rootPc) continue; // the lowest string sounds the root
        root = true; out.push(m); return;
      }
    });
    return out;
  }
  const GTR = [40, 45, 50, 55, 59, 64], UKE = [60, 64, 67, 69];

  /** How rich the chords of a family are. */
  const colourOf = (fam) => { const all = fam.A.concat(fam.B).join(' ').split(/[ /]/), n = all.filter((c) => /[79]/.test(c.replace('add9', ''))).length / all.length; return fam.gen === '7' || n > 0.5 ? '7' : fam.gen === 'tri' || n < 0.12 && !fam.gen ? 'tri' : 'add'; };
  /** Chord colours for progressions the engine invents itself. */
  function dress(r, sym, how) {
    const minor = /^[b#]?[iv]+$/.test(sym);
    if (how === 'tri') return r.chance(0.12) && !minor ? sym + 'add9' : sym;
    if (how === '7') return minor ? sym + r.pick(['7', '9', '9']) : sym === 'V' || sym === 'bVII' ? sym + r.pick(['6', '9']) : sym + r.pick(['maj7', 'maj9']);
    return r.chance(0.3) ? sym + (minor ? '7' : r.pick(['add9', 'add9', 'sus2'])) : sym;
  }

  // ------------------------------------------------------------------ hooks
  /** Writes an 8-bar melody many times and keeps the one that scores best as a tune. */
  function writeHook(r, o) {
    const { bars, scale, lo, hi, feel, dens, big } = o, bank = FEEL[feel];
    const mid = lerp(lo, hi, big ? 0.55 : 0.42);
    let best = null, bestS = -1e9;
    for (let c = 0; c < 48; c++) {
      const thin = (str) => { let q = pat(str).map((h) => h.s); const want = Math.max(2, Math.round(q.length * lerp(0.55, 1.05, dens))); while (q.length > want) q.splice(r.int(1, q.length - 1), 1); return q; };
      const a = thin(r.pick(bank)), b = thin(r.pick(bank)), a2 = r.chance(0.5) ? a : a.slice(0, Math.max(2, a.length - 1)), end = r.pick([[0], [0, 4], [0, 2, 4], [0, 6]]);
      const rest = dens < 0.4 ? r.pick([[1, 3, 5, 7], [1, 3, 7], [3, 5, 7]]) : dens < 0.55 ? r.pick([[3, 7], [1, 5], [3]]) : r.pick([[], [], [3], [7]]);
      const plan = r.pick([[a, b, a, end, a, b, a2, end], [a, a, b, end, a, a, b, end], [a, b, a, b, a2, b, a, end], [a, end, a, end, a, b, b, end]]);
      const step = r.pick([[1, 1, -2, 1, 2, -1], [-1, -1, 2, -1, -1, 1], [2, -1, -1, 2, -1, -1], [0, 0, 1, -1, 0, 2], [0, 2, 0, -1, 0, -1], [3, -1, -1, -1, 1, 1], [-2, 1, 1, 1, -2, 1], [0, 0, 0, -1, 2, -1], [4, -1, -2, 1, -1, -1]]);
      const turn = r.pick([1, 1, -1, 1]);
      const notes = [];
      let prev = Math.round(mid) + r.int(-3, 3), s = 0, first = null;
      for (let k = 0; k < 8; k++) {
        const cells = plan[k] === end && rest.includes(k) ? end.slice(0, 1) : rest.includes(k) ? [] : plan[k];
        cells.forEach((st, i) => {
          const ch = bars[k % bars.length](st), nextS = i + 1 < cells.length ? cells[i + 1] : 16, d = nextS - st;
          const strong = st % 8 === 0 || d >= 4 || i === cells.length - 1;
          const ok = strong ? ch.pcs : ch.scale;
          let want;
          if (plan[k] === a && first && i === 0) want = first;
          else want = prev + step[i % step.length] * (plan[k] === b ? turn : 1) * 1.7;
          if (want > hi - 1) want = prev - 3; if (want < lo + 1) want = prev + 3;
          want = clamp(want + (mid - prev) * 0.08, lo, hi);
          let m = null; for (let q = lo; q <= hi; q++) if (ok.includes(mod12(q)) && (m === null || Math.abs(q - want) < Math.abs(m - want))) m = q;
          if (m === null) m = Math.round(want);
          // the root under a major seventh, or any note a semitone above a chord note, sounds sour when held
          if (strong && ch.pcs.some((p) => p !== mod12(m) && mod12(m - p) === 1 && ch.pcs.includes(mod12(m - 1)))) s -= 1.6;
          if (k === 0 && i === 0) first = m;
          notes.push({ k, st, d, m, end: i === cells.length - 1, strong });
          prev = m;
        });
      }
      if (notes.length < 4) continue;
      const ms = notes.map((n) => n.m), top = Math.max(...ms), low = Math.min(...ms), span = top - low;
      let same = 0, big2 = 0, stepw = 0, run = 0;
      for (let i = 1; i < ms.length; i++) { const d = Math.abs(ms[i] - ms[i - 1]); if (!d) { same++; run++; if (run > 3) s -= 1; } else run = 0; if (d > 0 && d <= 2) stepw++; if (d > 7) big2 += 1; if (d > 4 && i + 1 < ms.length && Math.sign(ms[i + 1] - ms[i]) !== Math.sign(ms[i] - ms[i - 1])) s += 0.25; }
      const n = ms.length;
      s += (stepw / n) * 3 - big2 * 1.2 - Math.abs(same / n - 0.2) * 3;
      s -= span < 5 ? (5 - span) * 0.8 : span > 14 ? (span - 14) * 0.5 : 0;
      s -= ms.filter((x) => x === top).length > n * 0.25 ? 1 : 0;
      s += new Set(ms).size >= 4 ? 0.8 : -1;
      const last = notes[notes.length - 1], home = mod12(last.m - o.keyPc); if (home === 0 || home === 7 || home === 3 || home === 4) s += 1;
      s += r.float() * 0.8;
      if (s > bestS) { bestS = s; best = notes; }
    }
    return best || [];
  }

  // ------------------------------------------------------------------ main
  MG.composeBand = function (settings) {
    const st = MG.flavored(settings.style, settings.flavor), cx = st.band, seed = settings.seed, rs = settings.reseed || {};
    const R = (label, part) => new RNG(rs[part] ? seed + '.' + rs[part] : seed, 'band/' + settings.style + st.flavorIndex + '/' + label);
    const rA = R('arch'), rH = R('harmony', 'chords'), rP = R('palette');
    const E = settings.energy, eShift = (E - 6) * 0.1, fine = !(settings.engine < 6), heavy = !(settings.engine < 7), clear = !(settings.engine < 8), airy = fine && ['soft', 'bed', 'groove', 'pop'].includes(cx.kind); // fine: since version 6 songs are balanced, and played with more touch; heavy: since version 7 they have the weight of finished records

    // ---------------- key and scale
    const SC = { major: 'ionian', minor: 'aeolian', dorian: 'dorian', mixolydian: 'mixolydian', lydian: 'lydian', phrygian: 'phrygian' };
    rA.pick(cx.arcs);
    let famId = rH.pick(cx.prog), keyPc = rA.int(0, 11);
    // the tune and the chords of another song, if this one was turned into this style (theme.js)
    const th = settings.theme ? MG.THEME.view(settings.theme, { modes: cx.prog.map((p) => MG.BAND.PROGS[p].mode), want: SC[settings.scale], meters: [4], colour: colourOf(MG.BAND.PROGS[famId]), r: R('borrowed') }) : null;
    const want = th ? th.mode : SC[settings.scale];
    if (want && MG.BAND.PROGS[famId].mode !== want) {
      const soft = /7|9/.test(MG.BAND.PROGS[famId].A[0]);
      famId = cx.prog.find((p) => MG.BAND.PROGS[p].mode === want) || { ionian: soft ? 'dream' : 'pop', aeolian: soft ? 'min7' : 'popmin', dorian: 'dorian', mixolydian: soft ? 'funk' : 'rock', lydian: 'lydian', phrygian: 'phryg', harmonic: 'latin' }[want];
    }
    const fam = MG.BAND.PROGS[famId], mode = th ? th.mode : fam.mode, minor = th ? th.minor : fam.minor;
    if (th) keyPc = th.key;
    if (Number.isInteger(settings.key) && settings.key >= 0 && settings.key < 12) keyPc = settings.key;
    const scaleOf = (shift) => T.MODES[mode].map((i) => mod12(keyPc + shift + i));
    const ending = ['fade', 'stinger', 'natural'].includes(settings.ending) ? settings.ending : cx.stinger && E >= 6 && !MG.FORM.dies(settings) ? 'stinger' : 'natural';

    // ---------------- whole bars that fill the exact length
    let bpm = settings.bpm, barSec = 240 / bpm;
    const usable = settings.duration - OFFSET, wantTail = ending === 'fade' ? 0.25 : Math.min(ending === 'stinger' ? 1.9 : cx.tail, usable * 0.2);
    let bars = Math.max(1, Math.round((usable - wantTail) / barSec));
    let tail = usable - bars * barSec;
    if (ending === 'fade' ? tail < 0.1 || tail > 1.2 : tail < Math.min(1.5, wantTail) || tail > wantTail + 1.1) { tail = wantTail; barSec = (usable - tail) / bars; bpm = 240 / barSec; }
    // the form: which sections there are, and how the track opens (forms.js)
    const form = MG.FORM.plan({ settings, r: R('form'), kind: cx.kind, shapes: cx.shapes, starts: cx.starts, arcs: cx.arcs, bars, barSec, beats: 4, wantTail, introI: 0.16, drums: cx.drum[0] !== 'none' && cx.drum[0] !== 'soft' });
    const hit = form.pre && !form.edge ? form : null, arcName = form.shape, introBars = form.introBars;
    if (form.bars) ({ bars, barSec, bpm, tail } = form);
    const beatSec = barSec / 4, stepSec = beatSec / 4, total = bars * 16;
    const [grid, amt] = cx.sw, cell = grid === 8 ? 4 : 2;
    /** Seconds at an absolute 16th step, with this song's swing. */
    const tm = (x) => { const c = Math.floor(x / cell), p = x / cell - c; return OFFSET + (c + (p < 0.5 ? p * 2 * amt : amt + (p - 0.5) * 2 * (1 - amt))) * cell * stepSec; };

    // ---------------- form
    let at = 0; const occ = {};
    const sections = form.list.map((s, i) => {
      const o = s.run ? occ[s.type] - 1 : (occ[s.type] = (occ[s.type] || 0) + 1) - 1, sec = { type: s.type, box: s.box, bars: s.bars, start: at, index: i, occ: o, I: clamp(s.I, 0.06, 1), shift: 0, time: at ? tm(at * 16) : 0 };
      if (s.flat) Object.assign(sec, { flat: true, tag: s.tag, way: s.way, sub: s.sub || 0, run: s.run || 0, sung: s.sung || 0, touch: s.touch || 1, out: new Set((s.out || '').split(' ').filter(Boolean)), peak: !!s.peak, stop: s.stop, set: !!s.set, lv0: s.lv, lv1: s.lv1 == null ? s.lv : s.lv1 });
      at += s.bars; return sec;
    });
    const lastB = sections.map((s) => s.type).lastIndexOf('B');
    sections.forEach((s) => {
      if (s.flat) { // a song: its sections come with their level, and stay on it
        const up = s.type === 'C' || s.type === 'intro' ? eShift * 0.5 : eShift;
        s.isPeak = s.peak; s.lv = s.lv0 + up; s.lv1 += up;
        return;
      }
      s.isPeak = hit ? s.type === 'B' && !s.occ : s.index === lastB && lastB > 0;
      // the level says how many layers play: 1 = hints, 2 = verse, 3 = chorus, 4 = everything
      s.lv = (s.type === 'intro' ? 0.75 + s.I * 1.3 : s.type === 'A' ? 1.65 + s.I * 1.05 + (s.occ ? 0.2 : 0) : s.type === 'B' ? 2.55 + s.I * 0.95 + (s.isPeak ? 0.3 : 0) : s.type === 'C' ? 0.6 + s.I * 1.5 : 1.05) + (s.type === 'C' || s.type === 'intro' ? eShift * 0.5 : eShift);
    });
    let lift = null;
    if (settings.lift && lastB > 0 && sections[lastB].start >= bars * 0.35) { for (let i = lastB; i < sections.length; i++) sections[i].shift = 2; lift = sections[lastB]; }
    const secOf = []; sections.forEach((s) => { for (let k = 0; k < s.bars; k++) secOf.push(s); });
    const level0 = (b) => { const s = secOf[b], k = b - s.start; if (s.flat) return lerp(s.lv, s.lv1, s.bars > 1 ? k / (s.bars - 1) : 0) + (s.tag === 'V' && s.bars >= 8 && k >= s.bars / 2 ? 0.25 : 0); return s.lv + (s.bars >= 8 && k >= s.bars / 2 ? 0.28 : 0); };
    // an energy curve somebody drew over the song (forms.js): for every bar how many steps, on a scale of 10, it is above or below
    // what it would be; pauses and openings that are one big hit stay what they are
    const fixed = (s) => s.tag === 'Z' || s.way === 'hit' || s.way === 'fill', STEP = 0.325, marks = settings.marks, mark = marks ? (r, key) => marks.at(r, key) : () => {}, kept = marks ? (key, x) => marks.keep(key, x) : (key, x) => x;
    const drawn = MG.FORM.barsOfCurve(settings.curve, bars, (b) => tm(b * 16), settings.duration); if (drawn) drawn.forEach((d, b) => { if (fixed(secOf[b])) drawn[b] = 0; });
    const more = drawn ? (b) => (drawn[b] || 0) * STEP : () => 0, level = drawn ? (b) => clamp(level0(b) + more(b), 0.45, 4.2) : level0;
    /** Where the curve rises in the middle of a section, everybody arrives as if a new one began. */
    const climbs = (b) => !!drawn && b > 0 && b < bars && secOf[b] === secOf[b - 1] && drawn[b] - drawn[b - 1] >= 1.5 && level(b) > 1.8;
    /** Is this part (drums, core = kick and snare, bass, chords, tune, extras) silent in bar k of section s? */
    const off0 = (s, k, what) => {
      if (!s.flat) return false;
      if (s.set) return s.out.has(what); // a given form says exactly who plays
      const later = s.bars < 2 || k >= s.bars / 2, v = s.sub % 4;
      if (s.way === 'beat' && what === 'bass') return !(v === 1 && later);
      if (s.way === 'beat' && what === 'core') return v === 2 && !later;
      if (s.way === 'riff') { if (what === 'drums') return v === 3 || (v === 1 && !later); if (what === 'core') return v < 2 || v === 3; if (what === 'bass') return v === 3 || (v === 0 && !later); }
      if (s.way === 'hook' && what === 'core') return true;
      if (s.way === 'hook' && what === 'drums') return !(v % 2 && later);
      if ((s.way === 'short' || s.way === 'slow') && (what === 'core' || what === 'bass')) return v % 2 ? !later : what === 'core';
      return s.out.has(what);
    };
    // more energy brings back who was resting, less sends them away, the rhythm section first; instrumentals stay without the tune
    const WAKES = { core: 2.2, bass: 1.9, drums: 1.7, chords: 1.5, extras: 1.5 }, SLEEPS = { core: 1.55, bass: 1.1, drums: 1, tune: 1.25 };
    const off = !drawn ? off0 : (s, k, what) => { const d = drawn[s.start + k], is = off0(s, k, what); return !d ? is : d > 0 ? is && !(level(s.start + k) >= WAKES[what]) : is || level(s.start + k) < SLEEPS[what]; };
    /** The same, for the few touches that other songs keep: only a given form silences them. */
    const none = (s, what) => s.set && s.out.has(what);

    // ---------------- chords
    const sings = (s) => !off(s, 0, 'tune') && (s.tag !== 'P' || s.set), lent = th && !rs.chords ? th : null, tunes = {}; // what is borrowed: the chords, and the tune
    if (th && !rs.melody) for (const id of ['A', 'B']) tunes[id] = MG.THEME.ease(th.hook[id], cx.kind, th.bars * barSec);
    if (th) MG.THEME.follow(sections, sings, th.bars);
    let hr = rH.pick(cx.hr); if (lent) hr = lent.slow ? 2 : 1;
    const tonicOf = () => (minor ? 'i' : 'I');
    const own = (len, start) => {
      if (!fam.gen || !rH.chance(0.45)) return null;
      let go = start; try { return MG.CINE.walkChords(rH, mode, go, len).map((x) => dress(rH, x, fam.gen)); } catch (e) { go = tonicOf(); }
      return MG.CINE.walkChords(rH, mode, go, len).map((x) => dress(rH, x, fam.gen));
    };
    const tonic = minor ? 'i' : 'I', pickP = (l) => rH.pick(l).split(' ');
    const progA = own(4, tonic) || pickP(fam.A), progB = rH.chance(0.2) ? progA : own(4, minor ? 'bVI' : mode === 'ionian' ? 'IV' : tonic) || pickP(fam.B), progC = pickP(fam.C);
    const turn = rH.chance(0.45) && fam.A !== undefined ? pickP(fam.B)[3] : null;
    /** The chord in bar k of a section, at a 16th of that bar. */
    const chordIn = (s, k, st0) => {
      const nx = sections[s.index + 1];
      // openings use the chords of what follows, and one song in two has its instrumentals over the chorus
      const big = s.type === 'B' || (s.flat && (s.type === 'intro' ? s.way === 'hook' || (nx && nx.type === 'B') : (s.tag === 'I' || s.tag === 'i') && s.sub % 2 === 1));
      let sym, split;
      if (lent) {
        const P = lent.sheet[big ? 'B' : s.type === 'C' || s.tag === 'P' ? 'C' : 'A'], two = P[MG.THEME.bar(k + s.from, P.length)];
        split = two.length > 1; sym = two[split && st0 >= 8 ? 1 : 0].sym;
      } else {
        const P = big ? progB : s.type === 'C' || s.tag === 'P' ? progC : progA, L = P.length * hr;
        const q = (s.type === 'intro' && s.way !== 'hook') || s.tag === 'P' ? (((k - s.bars) % L) + L) % L : (k + (s.run || 0)) % L;
        let c = P[Math.floor(q / hr)];
        if (turn && s.type !== 'intro' && s.tag !== 'P' && !(nx && nx.run) && s.bars >= 8 && k === s.bars - 1 && hr === 1) c = turn;
        const two = c.split('/'); sym = two.length > 1 ? two[(hr === 2 ? q % 2 : st0 >= 8) ? 1 : 0] : c; split = two.length > 1 && hr === 1;
      }
      const ch = T.parseChord(sym), root = mod12(keyPc + s.shift + ch.root), pcs = ch.tones.map((t) => mod12(root + t));
      return { sym, root, pcs, triad: pcs.slice(0, 3), split, scale: T.chordScale(scaleOf(s.shift), pcs, mod12(keyPc + s.shift)), s };
    };
    const chordAt = (b, st0) => { const s = secOf[clamp(b, 0, bars - 1)]; return chordIn(s, b - s.start, st0); };
    /** The chord changes of one bar: [{s0, s1, chord}] */
    const cuts = (b) => { const a = chordAt(b, 0); return a.split ? [{ s0: 0, s1: 8, c: a }, { s0: 8, s1: 16, c: chordAt(b, 8) }] : [{ s0: 0, s1: 16, c: a }]; };

    // ---------------- this song's own band
    const pal = { felt: false, comp: rP.pick(cx.comp), kit: cx.drum[1], breath: false };
    pal.comp2 = rP.pick(cx.comp2.filter((x) => x[0] !== pal.comp[0]).concat([]).length ? cx.comp2.filter((x) => x[0] !== pal.comp[0]) : cx.comp2.length ? cx.comp2 : [null]);
    pal.pad = rP.pick([['pad', 'hold'], ['pad', 'hold'], ['choir', 'hold'], ['c_vla', 'hold']]);
    pal.bass = rP.pick(cx.bass);
    const leads = cx.lead.filter((x) => WHO[x][0] !== pal.comp[0]), chosen = WHO[settings.lead] ? settings.lead : null;
    pal.A = chosen || rP.pick(leads.length ? leads : cx.lead);
    { const o = leads.filter((x) => x !== pal.A); pal.B = chosen || (rP.chance(0.55) || !o.length ? pal.A : rP.pick(o)); pal.A2 = o.length ? rP.pick(o) : pal.A; }
    if (!chosen && (tunes.A || tunes.B)) { // a borrowed tune goes to an instrument that can play all of it
      const r = R('singer'), fit = (tune, who, not) => { const all = MG.THEME.singers(tune, leads.length ? leads : cx.lead, (w) => WHO[w].slice(1, 3)), some = all.filter((w) => w !== not); return all.includes(who) ? who : r.pick(some.length ? some : all); };
      pal.B = fit(tunes.B || tunes.A, pal.B); pal.A = fit(tunes.A || tunes.B, pal.A); pal.A2 = fit(tunes.A || tunes.B, pal.A2 === pal.A ? '' : pal.A2, pal.A);
    }
    { const o = cx.ans.filter((x) => x !== pal.A && x !== pal.B); pal.ans = rP.pick(o.length ? o : ['bell']); }
    const verse = cx.verse === 'light' ? rP.pick(['none', 'sparse', 'sparse', 'half']) : 'full';
    const introWay = rP.pick(['chords', 'chords', 'beat', 'hook', 'bassline']);
    const breakWay = () => rA.pick(cx.brk);

    const sig = {
      src: rP.pick(['c_glass', 'c_bowvib', 'c_flute', 'c_chime', 'c_piano', 'c_clar', 'c_vibes', 'g_eg', 'g_rho', 'g_nyl', 'c_vla']),
      grain: rP.range(0.09, 0.42), overlap: rP.range(5, 10), spray: rP.range(0.1, 0.9), jitter: rP.range(3, 14), reverse: rP.range(0, 0.6),
      oct: [rP.range(0, 0.35), rP.range(0, 0.1), rP.range(0, 0.2)], motion: rP.range(0.05, 0.4), depth: rP.range(0.15, 0.6), tone: rP.range(1600, 5600), width: rP.range(0.5, 1),
      partials: [], bright: rP.range(0.7, 2), decay: rP.range(0.5, 1.8), attack: rP.range(0.002, 0.006), seed: seed + '/' + settings.style + st.flavorIndex,
    };
    const stretch = rP.chance(0.5) ? 0 : rP.range(0.0005, 0.005);
    for (let k = 1; k <= 8; k++) sig.partials.push({ f: k * Math.sqrt(1 + stretch * k * k), a: Math.pow(k, -sig.bright) * rP.range(0.4, 1.2) });

    const rN = R('name'), words = MG.NAME_WORDS[settings.style], ev = [];
    const song = {
      engine: 4, shape: arcName, start: form.start, settings, style: st, styleKey: settings.style, seed, name: th ? MG.nameOf(th.src.style, th.src.flavor, seed) : rN.pick(words[0]) + ' ' + rN.pick(words[1]), flavorName: st.fname, flavorIndex: st.flavorIndex, introBars,
      bpm, barSec, beatSec, stepSec, swing: amt, bars, tail, meter: 4, duration: settings.duration, endT: OFFSET + bars * barSec,
      keyPc, minor, mode, scalePcs: scaleOf(0), ending, sections, events: ev, kickTimes: [], inst: { drums: cx.drum[0] },
      fadeOut: ending === 'fade' ? Math.min(6, Math.max(2.5, settings.duration * 0.15)) : 0,
      pal, sig, hall: rP.range(1.5, 2.1) * (0.75 + 0.4 * cx.wet), mix: cx.mix, wet: cx.wet, pump: cx.pump, drive: cx.drive, lofi: cx.lofi,
    };
    const MN = { ionian: ' major', lydian: ' lydian', mixolydian: ' mixolydian', dorian: ' dorian', phrygian: ' phrygian' };
    song.keyName = T.NOTE_NAMES[keyPc] + (MN[mode] || ' minor');
    song.lift = lift ? { t: lift.time, shift: 2, keyName: T.NOTE_NAMES[mod12(keyPc + 2)] + (minor ? ' minor' : ' major') } : null;

    const riff = cx.riff ? writeRiff(R('riff', 'chords'), cx.riff, mode) : null;
    /** The riff in bar b, bent to the chord there: [{s, v, deg, acc, slide, root}] */
    const riffAt = (b) => {
      const s = secOf[b], k = b - s.start + (s.run || 0), list = riff[k % 4], cs = cuts(b);
      return list.map((n) => {
        const c = (cs[1] && n.s >= 8 ? cs[1] : cs[0]).c; let deg = n.deg;
        if (deg !== 6 && !c.scale.includes(mod12(c.root + deg))) deg += c.scale.includes(mod12(c.root + deg + 1)) ? 1 : -1; // stay in the key (6 is the blue note)
        return Object.assign({}, n, { deg, root: c.root });
      });
    };

    /** One note: s and d in 16th steps from the start of the song. */
    const add = (part, inst, s, d, m, v, x) => {
      const t0 = tm(s), e = Object.assign({ part, inst, t: Math.max(0, t0 + ((x && x.dt) || 0)), d: Math.max(0.05, tm(s + d) - t0), m, v: clamp(v, 0.04, 1), s, n: d }, x || {});
      ev.push(e); return e;
    };

    // ---------------- how each section hands over to the next
    const handover = sections.map((s, i) => {
      const nx = sections[i + 1];
      mark(rA, 'over' + i);
      if (!nx || s.way === 'hit' || s.way === 'fill' || s.tag === 'Z') return null;
      const from = s.flat ? s.lv1 : s.lv, up = nx.lv - from > 0.4;
      let way = up ? breakWay() : nx.lv < from - 0.6 ? 'fill' : 'small';
      if (drawn) { const step = nx.lv - from + more(nx.start) - more(nx.start - 1); if (step > 0.4 !== up) way = step > 0.4 || step < -0.6 ? 'fill' : 'small'; }
      if (s.flat && up && way === 'none') way = 'fill';
      if (way === 'roll' && (s.bars < 2 || nx.type !== 'B')) way = 'fill';
      const len = way === 'stop' ? rA.pick([2, 4, 4, 8]) : 0;
      return { way, len, at: (s.start + s.bars) * 16 };
    });

    // ================================================================== drums
    const rD = R('drums', 'drums'), G = MG.BAND.GROOVES[cx.drum[0]], own7 = !heavy ? null : cx.drum[1][0] === 't' && ['afro', 'amap'].includes(cx.drum[0]) ? HEAVY.afro : HEAVY[cx.drum[1]], kit = heavy ? Object.assign({}, KITS[cx.drum[1]], clear ? SMOOTH : own7) : KITS[cx.drum[1]], kicks = [...Array(bars)].map(() => []);
    const lay = Math.max(G.lay || 0, (clear && LAID[cx.kind]) || 0) / 1000, beats = heavy && MG.BAND.BEATS[cx.drum[0]], beat = beats ? rD.pick(beats) : {}, used = new Set(), gains = (heavy && MG.BAND.GAINS[cx.drum[0]]) || [];
    /** The kick is tuned to the song: its first note, or the fifth, wherever that lies between 41 and 58 Hz. */
    const deep = deepOf(keyPc), talk = 48 + mod12(keyPc - 48) > 55 ? 36 + mod12(keyPc - 48) : 48 + mod12(keyPc - 48);
    const D = (role, s, v, x) => {
      const inst = kit[role] || PERCS[role]; if (!inst) return;
      const late = role === 's' || role === 'c' || role === 'r' || role === 'sn' ? lay : 0, loose = role === 'k' ? 0.0015 : 0.0035;
      const e = Object.assign({ part: 'drums', inst, role, s, t: Math.max(0, tm(s) + late + rD.gauss() * loose), d: 0, m: 0, v: clamp(v, 0.05, 1) }, x || {});
      if (TUNED.has(inst)) e.m = deep; if (MANY.has(inst)) e.br = v > 0.86 && role === 'k' ? 0 : Math.floor(s * 2) % (inst === 'h7' || inst === 'rmb' ? 2 : 3); if (inst === 'tkd') { e.m = talk + (Math.floor(s) % 3 === 2 ? 3 : 0); e.br = Math.floor(s) % 2; }
      ev.push(e);
      if (role === 'k') kicks[Math.floor(s / 16)] && kicks[Math.floor(s / 16)].push(s % 16);
    };
    const rows = G.rows.concat(gains).filter((x) => rD.chance(x[4] == null ? 1 : x[4])).map(([role, th, vel, alts]) => {
      const set = !used.has(role) && beat[role]; used.add(role);
      const two = (set || rD.pick(alts)).split('|').map(pat);
      const spare = []; for (let s = 1; s < 16; s++) if (!two[0].some((h) => h.s === s)) spare.push(s);
      return { role, th, vel, two: two.length > 1 ? two : [two[0], two[0]], spare };
    });
    const CORE = new Set(['k', 's', 'c', 'r', 'cj', 'cs', 'sd', 'bd', 'tk']);
    const rollTo = rD.pick([2, 3, 4]), steady = (x) => 'hdox'.includes(x.role) && x.two[0].length > 3;
    for (let b = 0; b < bars; b++) {
      const s = secOf[b], k = b - s.start, L = level(b), h = handover[s.index], lastBar = k === s.bars - 1, b0 = b * 16, inner = climbs(b + 1);
      mark(rD, 'drums' + b);
      if (s.type === 'outro' && lastBar && s.bars > 1 && ending !== 'fade') continue;
      if (s.way === 'hit') continue;
      if (s.way === 'fill') { // the drummer counts the band in
        const seq = G.fill === 'ac' || G.fill === 'light' || G.fill === 'perc' ? rD.pick([['s', '', 's', '', 't1', 't1', 't2', 't2', 's', 's', 't1', 's', 't2', 't2', 's', 's'], ['', '', '', '', 's', '', 's', 's', 't1', 't1', 't1', 't1', 't2', 't2', 't2', 't2'], ['k', '', '', '', 'k', '', '', '', 's', 's', 's', 's', 't1', 't2', 's', 's']]) : rD.pick([['c', '', '', '', 'c', '', '', '', 'c', '', 'c', '', 'c', 'c', 'c', 'c'], ['k', '', '', '', 'k', '', '', '', 'k', '', 's', '', 's', 's', 's', 's'], ['s', '', '', 's', '', '', 's', '', 's', '', 's', '', 's', 's', 's', 's']]);
        seq.forEach((q, i) => { if (q) D(q, b0 + i, 0.5 + 0.42 * (i / 15)); });
        kicks[b].sort((p, q) => p - q);
        continue;
      }
      const introCut = s.flat ? off(s, k, 'core') && s.type === 'intro' : s.type === 'intro' && (introWay === 'chords' || introWay === 'hook') && s.bars > 1;
      const mute = off(s, k, 'drums'), noCore = off(s, k, 'core'), rise = s.tag === 'P' && s.bars > 1 && G.fill !== 'none' && G.fill !== 'light' && G.fill !== 'perc';
      const fillFrom = lastBar && h ? (h.way === 'small' ? 14 : h.way === 'fill' ? (s.lv > 2.6 ? 8 : 12) : h.way === 'roll' ? 0 : 16) : (k % 4 === 3 && rD.chance(0.35) && L > 1.8) || inner ? (inner ? 8 : 14) : 16;
      const stopAt = lastBar && h && h.way === 'stop' ? 16 - h.len : 16;
      // a drummer has two hands: only one thing keeps time, the loudest one this section reaches
      const keeper = G.hands ? rows.filter((x) => steady(x) && L >= x.th).sort((p, q) => q.th - p.th)[0] : null;
      for (const x of rows) {
        if (keeper && x !== keeper && steady(x)) continue;
        if (mute || (noCore && CORE.has(x.role)) || (rise && (x.role === 's' || x.role === 'c' || (x.role === 'k' && k >= s.bars / 2)))) continue;
        if (L < x.th || (introCut && CORE.has(x.role)) || (s.type === 'C' && L < 1.45 && CORE.has(x.role))) continue;
        const loud = x.vel * (0.72 + 0.09 * Math.min(4, L));
        const hits = x.role === 'k' && G.follow && riff ? riffAt(b).filter((q) => q.s % 1 === 0).map((q) => ({ s: q.s, v: q.acc ? 1 : 0.8 })) : x.two[k % x.two.length].slice();
        // small changes so no two phrases are the same
        if (k % 4 === 3 && x.role !== 's' && x.role !== 'c' && x.role !== 'sn' && x.spare.length && rD.chance(0.4)) hits.push({ s: rD.pick(x.spare), v: x.role === 'k' ? 0.7 : 0.45 });
        if (k % 8 === 5 && hits.length > 3 && x.role !== 'k' && !CORE.has(x.role) && rD.chance(0.4)) hits.splice(rD.int(1, hits.length - 1), 1);
        // a hand that keeps time leans on the beat
        if (clear && ['h', 'sh', 'sk', 'd'].includes(x.role) && hits.length > 4 && hits.some((q) => q.s % 4 === 0)) hits.forEach((q, i) => { if (q.v === 1 && q.s % 4) hits[i] = { s: q.s, v: q.s % 2 ? 0.64 : 0.8 }; });
        for (const q of hits) {
          if (q.s >= stopAt || (q.s >= fillFrom && (x.role === 's' || x.role === 'c' || x.role === 'r' || (h && h.way === 'roll' && lastBar && x.role !== 'k')))) continue;
          if (x.role === 'h' && G.rolls && (q.s % 4 === 3)) { /* rolls are added below */ }
          D(x.role, b0 + q.s, loud * q.v * (0.92 + 0.14 * rD.float()) * (x.role === 'h' && q.s % 4 === 0 ? 1.05 : 1));
        }
      }
      // a build-up: the snare (or the floor tom of a real kit) doubles its pace towards the chorus
      if (rise) { const p = k / s.bars, gap = p < 0.5 ? 4 : lastBar && s.bars > 2 ? 1 : 2, who = G.fill === 'ac' ? (s.sub % 2 ? 't2' : 's') : 's'; for (let q = 0; q < stopAt; q += gap) D(who, b0 + q, 0.3 + 0.45 * ((k + q / 16) / s.bars) + (q % 4 ? 0 : 0.08)); if (p < 0.5 || G.fill === 'ac') [0, 4, 8, 12].forEach((q) => q < stopAt && !kicks[b].includes(q) && D('k', b0 + q, 0.8)); }
      if (G.rolls && !mute && L > 1.8 && stopAt === 16 && rD.chance(0.32 + 0.08 * L)) { const from = rD.pick([4, 6, 10, 12, 14, 14]), div = rD.pick([3, 4, 4, 6]), n = Math.min(from + 2, 16) - from; for (let i = 0; i < n * div / 2; i++) D('h', b0 + from + (i * 2) / div, 0.32 + 0.4 * (i / (n * div / 2))); }
      // fills
      if (fillFrom < 16 && L > 1.25 && G.fill !== 'none' && (s.flat ? !rise && (lastBar || inner || !(mute || noCore)) : !introCut)) {
        const hard = 0.45 + 0.12 * L, last = lastBar || inner, big = fillFrom <= 8 && last;
        if (h && h.way === 'roll' && lastBar) {
          for (let q = 0; q < 16; q += q < 8 ? 2 : 1) D(G.fill === 'build' || G.fill === 'el' ? 's' : 't1', b0 + q, 0.28 + 0.6 * (q / 16)); for (let q = 12; q < 16; q += 0.5) D('c', b0 + q, 0.3 + 0.5 * ((q - 12) / 4));
        } else if (G.fill === 'light') { if (last) [14, 15].forEach((q, i) => D(kit.s ? 's' : 'r', b0 + q, 0.26 + 0.12 * i)); }
        else if (G.fill === 'perc') { for (let q = Math.max(fillFrom, 10); q < 16; q++) if (rD.chance(0.75)) D(q % 3 === 0 ? 'cl' : q % 2 ? 'cg' : 'bh', b0 + q, hard * (0.7 + 0.05 * (q - 10))); }
        else if (G.fill === 'trap') { if (last) for (let q = 12; q < 16; q += 0.5) D('h', b0 + q, 0.3 + 0.1 * (q - 12)); if (big) D('s', b0 + 14, 0.7); }
        else if (G.fill === 'clap') { for (const q of big ? [8, 10, 12, 13, 14, 15] : [14, 15]) D('c', b0 + q, hard * 0.9); }
        else if (G.fill === 'el' || G.fill === 'build') { for (const q of big ? rD.pick([[8, 11, 14, 15], [10, 12, 13, 14, 15], [8, 10, 12, 14, 15]]) : [14, 15]) D('s', b0 + q, hard * (0.7 + 0.02 * q)); }
        else { // a drummer going round the kit
          const seq = big ? rD.pick([['s', 's', 't1', 't1', 't2', 't2'], ['s', '', 's', 't1', '', 't2', 't2', 's'], ['t1', 't1', 's', 't2', 't2', 's'], ['s', 's', 's', 's', 't1', 't2']]) : ['s', 't2'];
          const from = 16 - seq.length; seq.forEach((q, i) => { if (q) D(q, b0 + from + i, hard * (0.72 + 0.28 * (i / seq.length))); });
        }
      }
      // cymbal on arrival
      const rose = b ? more(b) - more(b - 1) : 0;
      if ((k === 0 || climbs(b)) && L > 2.3 && G.fill !== 'none' && G.fill !== 'light' && !mute && (k ? true : s.flat ? !b || s.type === 'B' || s.lv + rose > sections[s.index - 1].lv1 + 0.3 : b && s.lv + rose > sections[s.index - 1].lv + 0.3)) { D('x', b0, 0.5 + 0.1 * L); if (!kicks[b].includes(0)) D('k', b0, 0.95); }
      kicks[b].sort((p, q) => p - q);
    }

    // ================================================================== bass
    const rB = R('bass', 'bass'), [bi, line] = pal.bass, synth = !['g_ebass', 'g_up'].includes(bi), low = bi === 'b808' ? 25 : bi === 'logd' ? 29 : synth ? 28 : 28;
    const bn = (pc) => low + mod12(pc - low);
    const LINES = {
      lazy: ['x.........x..o..', 'x......x..x.....', 'x.....o...x...o.', 'x..x......x.....|x......o..x..o..'], pop: ['x..x..x.x.....o.', 'x.....x.x..x....', 'x...x...x...x.o.', 'x..x....x..x..o.'], r8: ['x.o.x.o.x.o.x.o.'], off: ['..x...x...x...x.', '..x...x...x..xx.'],
      house: ['..x..x....x..x..', 'x..x..x...x...x.', '..x...xx..x...x.', 'x..x...x..x..x..'], trop: ['x..x..x...x..x..', 'x..x..x.x.......'], edm: ['..x...x...x...x.', '.xxx.xxx.xxx.xxx', 'x..x..x...x..x..'], roll: ['.xxx.xxx.xxx.xxx', 'x.xxx.xxx.xxx.xx'], oct: ['x.o.x.o.x.o.x.o.'], pulse: ['xgogxgogxgogxgog', 'x.x.x.x.x.x.x.x.'],
      funk: ['x..o..x.o.x..o.o', 'x.ox..o.x..o.xo.', 'x..x.o..x.o..o.o', 'x...o.x.x..o.xo.', 'xx.....o..x.oo..'], afro: ['x..o..o...x.o...', 'x.....o.x.o...o.', 'x..x..o...o.x...', '..x..xo...x.o...'], dem: ['x..x..x.x..x..x.', 'x.....x.x.....x.', 'x..x....x..x....'],
      reggae: ['x...o.o...x.o...', '..x.x.o...x...o.', 'x..x..x.......oo', '....x.x.x.o.x...'], bossa: ['x.....ox.....o..', 'x.....o.x.....o.'], tumbao: ['......x.....x...'], two: ['x.......x.......', 'x.......x.....o.'], oom: ['x...x...x...x...', 'x.......x.......'], ride: ['x.xxx.xxx.xxx.xx', 'x.xxx.x.x.xxx.x.'], rumble: ['.xox.xox.xox.xox', '.xxo.xxo.xxo.xxo'], log: ['...x..x...x..xx.', 'x..x...x..x...x.|...x..xx..x.x...', '..x..x..x..x..x.', '...x..x..xx.....|x..x..x...x..x..'],
    };
    const lp = (LINES[line] ? (heavy && beat.b && ['afro', 'lazy', 'log', 'pop'].includes(line) ? beat.b : rB.pick(LINES[line])).split('|') : ['']).map(pat), octs = rB.range(0.15, 0.5), slides = rB.chance(0.6);
    // another take of the bass keeps its groove but puts pickups and rests in places of its own
    const bend = rs.bass ? { every: rB.pick([1, 2, 2, 4]), at: rB.pick([13, 14, 14, 15]), rest: rB.chance(0.4) ? rB.pick([1, 2]) : 0, rise: rB.chance(0.4) } : null;
    if (heavy && lp.length < 4 && LINES[line] && LINES[line].length > 1 && !['pulse', 'roll', 'edm', 'rumble', 'ride', 'oom', 'two'].includes(line)) { const alt = pat(rB.pick(LINES[line]).split('|').pop()); if (lp.length < 2) lp.push(lp[0]); lp.push(lp[0], alt); } // a phrase of four bars, with an ending of its own
    // how much of its place a note fills, and how long (in 16ths) it may ring: the deep end needs holes, or the next kick is not felt
    const fill = !heavy ? 0.92 : ['groove', 'dance', 'rush'].includes(cx.kind) ? 0.68 : ['bed', 'soft'].includes(cx.kind) ? 0.9 : 0.82, most = heavy && ['groove', 'dance', 'rush', 'pop', 'tease'].includes(cx.kind) ? Math.max(3, 0.5 / stepSec) : 16;
    // since version 8: the low end falls silent between the booms, as on finished records (20 dB and more; ours fell 10)
    const FILL = { groove: 0.55, dance: 0.42, rush: 0.42, pop: 0.52, tease: 0.6, bed: 0.68, soft: 0.85 }, SEC = { groove: 0.34, dance: 0.2, rush: 0.18, pop: 0.27, tease: 0.36, bed: 0.55 };
    const fills = clear ? FILL[cx.kind] || 0.6 : fill, atMost = clear ? (SEC[cx.kind] ? Math.max(1.6, SEC[cx.kind] / stepSec) : 16) : most, bar808 = clear ? (['dance', 'rush'].includes(cx.kind) ? [0.45, 0.24] : [0.6, 0.4]) : [0.72, 0.52], tied = clear && SEC[cx.kind] ? (cx.kind === 'bed' ? 0.8 : 0.62) : 1;
    let prevB = null;
    const mono = [];
    const B = (s, d, m, v, x) => mono.push(add('bass', bi, s, d, m, v, x));
    for (let b = 0; b < bars; b++) {
      const s = secOf[b], k = b - s.start, L = level(b), b0 = b * 16, woken = !!drawn && drawn[b] > 0 && L > 2.1;
      mark(rB, 'bass' + b);
      if (s.flat ? s.way === 'hit' || off(s, k, 'bass') || (s.type === 'C' && L < 1.1 && line !== 'long') : s.type === 'intro' ? !(introWay === 'bassline' || L > 1.35) && s.bars > 1 : s.type === 'C' ? L < 1.1 && !['long'].includes(line) : false) continue;
      if (s.type === 'outro' && L < 0.8) continue;
      const cs = cuts(b), c = cs[0].c, nxt = chordAt(Math.min(b + 1, bars - 1), 0), root = bn(c.root), nroot = bn(nxt.root), base = 0.66 + 0.06 * Math.min(4, L);
      const calm = !woken && (s.type === 'C' || (s.type === 'intro' && !s.flat) || L < 1.75);
      const rootAt = (q) => bn((cs[1] && q >= 8 ? cs[1].c : c).root), fifth = (m) => (m + 7 <= low + 17 ? m + 7 : m - 5);
      const step = () => { const w = [nroot - 1, nroot + 1, nroot - 2, nroot + 2].filter((m) => c.scale.includes(mod12(m)) || nxt.scale.includes(mod12(m))); return w.length ? rB.pick(w) : fifth(root); };
      const turn = bend && k % bend.every === bend.every - 1; // a bar in which this take plays a pickup into the next
      if (line === 'long') {
        for (const g of cs) { const cut = turn && g.s1 === 16 ? bend.at : g.s1; B(b0 + g.s0, (cut - g.s0 - 0.3) * tied, bn(g.c.root), base, { br: L > 2.8 ? 1 : 0, atk: 0.03 }); if (cut < 16) B(b0 + cut, 15.7 - cut, nroot !== root ? step() : fifth(root), base * 0.85, { br: L > 2.8 ? 1 : 0 }); }
        continue;
      }
      if (line === 'walk' && !calm) {
        for (const g of cs) { const tones = [bn(g.c.root), bn(g.c.pcs[1]), bn(g.c.pcs[2])], half = g.s1 - g.s0 === 8, l = half ? [tones[0], step()] : [tones[0], tones[1] > tones[0] ? tones[1] : tones[2], rB.pick([tones[2], tones[1], tones[0] + 12 <= 47 ? tones[0] + 12 : tones[2]]), nroot !== tones[0] ? step() : tones[2]]; l.forEach((m, i) => { B(b0 + g.s0 + i * 4, 3.7, m, base * (i % 2 ? 0.9 : 1), { dt: rB.gauss() * 0.004 }); if (!half && rB.chance(0.12)) B(b0 + g.s0 + i * 4 + 2.5, 1, m, base * 0.45); }); }
        continue;
      }
      if (line === 'riff' && riff && !calm) {
        const list = riffAt(b), h = handover[s.index], cut = h && h.way === 'stop' && k === s.bars - 1 ? 16 - h.len : 16;
        list.filter((q) => q.s < cut).forEach((q, i, l) => {
          const nx = i + 1 < l.length ? l[i + 1].s : cut, r0 = bn(q.root), m = r0 + q.deg > low + 20 ? r0 + q.deg - 12 : r0 + q.deg, legato = bi === 'reese' || cx.riff === 'long';
          const x = { br: bi === 'acid' ? +q.acc : L > 2.7 ? 1 : 0, dt: synth ? 0 : rB.gauss() * 0.003 };
          if (q.slide && prevB != null && prevB !== m) x.gl = clamp(prevB - m, -12, 12);
          B(b0 + q.s, legato ? nx - q.s - 0.1 : Math.min((nx - q.s) * 0.9, q.acc ? 3.4 : 0.95), m, base * (0.6 + 0.4 * q.v), x); prevB = m;
        });
        continue;
      }
      let hits;
      if ((line === 'lock' || line === 'slide') && kicks[b].length) hits = [...new Set(kicks[b].filter((q) => q % 1 === 0))].map((q, i) => ({ s: q, v: i ? 0.85 : 1 }));
      else if (line === 'tumbao') hits = [{ s: 6, v: 0.9 }, { s: 12, v: 1 }];
      else hits = (calm && !['tumbao', 'log', 'reggae', 'bossa', 'oom', 'two'].includes(line) ? pat(rB.chance(0.7) ? 'x.......o.......' : 'x...............') : lp[k % lp.length] || pat('x.......x.......')).slice();
      if (!hits.length) hits = [{ s: 0, v: 1 }];
      if (bend && bend.rest && hits.length > 3 && k % 2) hits.splice(bend.rest, 1);
      if (turn) hits = hits.filter((q) => q.s < bend.at).concat({ s: bend.at, v: 0.8, up: true });
      const h = handover[s.index]; if (h && h.way === 'stop' && k === s.bars - 1) hits = hits.filter((q) => q.s < 16 - h.len);
      hits.forEach((q, i) => {
        const nx = i + 1 < hits.length ? hits[i + 1].s : 16, r0 = rootAt(q.s), lastHit = i === hits.length - 1;
        let m = r0, len = Math.min((nx - q.s) * fills, atMost), x = { dt: synth ? 0 : rB.gauss() * 0.004 };
        if (line === 'oct') { m = i % 2 ? r0 + 12 : r0; len = 1.5; }
        else if (line === 'tumbao') { m = q.s === 6 ? fifth(r0) : nroot; len = q.s === 6 ? 5.6 : 9; }
        else if (line === 'oom') { m = i % 2 ? fifth(r0) : r0; len = 2.4; }
        else if (line === 'two' || line === 'bossa') { m = i % 2 ? fifth(r0) : r0; if (lastHit && i > 1 && nroot !== r0) m = step(); }
        else if (line === 'reggae') { const t3 = [r0, r0, bn(c.pcs[1]), fifth(r0)]; m = t3[i % 4]; len = Math.min(len, 2.6); }
        else if (line === 'funk') { m = q.v < 1 && rB.chance(octs + 0.15) ? r0 + 12 : r0; if (lastHit && nroot !== r0 && rB.chance(0.6)) m = step(); else if (i > 1 && rB.chance(0.2)) m = r0 + 10 <= 50 && c.pcs.includes(mod12(r0 + 10)) ? r0 + 10 : fifth(r0); len = Math.min(len, q.v < 1 ? 1.1 : 1.9); }
        else if (line === 'log') { m = rB.chance(0.18) ? r0 + 12 : rB.chance(0.2) ? fifth(r0) : r0; len = Math.min(len, 3); if (heavy && rB.chance(0.4)) x.gl = prevB != null && prevB !== m ? clamp(prevB - m, -12, 12) : rB.pick([5, 7, -5]); }
        else if (line === 'edm' || line === 'roll' || line === 'pulse' || line === 'r8' || line === 'ride' || line === 'rumble') len = Math.min(len, clear ? (line === 'r8' ? 1.1 : 0.7) : line === 'r8' ? 1.75 : 1.1);
        else if (line === 'off' || line === 'house') { len = Math.min(len, 1.7); if (i && rB.chance(octs * 0.6)) m = r0 + 12; }
        else if (i && !calm) { if (lastHit && nroot !== r0 && rB.chance(0.45) && q.s >= 10) m = step(); else if (rB.chance(0.18)) m = fifth(r0); else if (rB.chance(octs * 0.35) && bi !== 'b808') m = r0 + 12; }
        if (q.up) { m = nroot !== r0 ? step() : bend.rise && bi !== 'b808' ? r0 + 12 : fifth(r0); len = nx - q.s - 0.2; }
        if (bi === 'b808') { len = heavy ? Math.min((nx - q.s) * bar808[0], Math.max(clear ? 2 : 3, bar808[1] / stepSec)) : nx - q.s - 0.1; if (prevB != null && prevB !== m && (line === 'slide' ? rB.chance(0.6) : slides && i && rB.chance(0.3))) x.gl = prevB - m; }
        B(b0 + q.s, len, m, base * (0.62 + 0.38 * q.v), Object.assign(x, { br: L > 2.7 ? 1 : 0 })); prevB = m;
      });
    }

    // ================================================================== chords
    const rC = R('chords', 'chords'), rS = R('shape');
    const memory = {};
    const voicing = (inst, c) => {
      const [center, n] = SEAT[inst] || [62, 4];
      if (inst === 'g_uke') return fretted(UKE, c.pcs.length > 3 ? c.pcs : c.triad, c.root, 1, 0, 4).concat(fretted([67], c.triad, c.root, 1, 0, 4));
      const pcs = n <= 3 && c.pcs.length > 3 ? [c.pcs[1], c.pcs[3], c.pcs[4] != null ? c.pcs[4] : c.pcs[2]] : c.pcs.length > 4 ? c.pcs.slice(1) : c.pcs; // with rich chords the bass has the root
      let v = T.voiceChord(pcs, center, memory[inst], n); memory[inst] = v;
      if (['pad', 'choir', 'ssaw', 'c_vla'].includes(inst) && v.length === 4) v = [v[0], v[1] - 0, v[2], v[3]].map((m, i) => (i === 1 && m - 12 > 45 ? m - 12 : m)).sort((p, q) => p - q);
      return v;
    };
    const loopShape = rC.pick(ARPS), loopRh = pat(rC.pick(['x..x..x...x.....', 'x.x...x...x.....', 'x..x..x.x..x....', 'x.....x...x.x...', 'x...x..x..x.....'])), strumA = rC.pick(STRUM), strumB = rC.pick(STRUM), pickA = rC.pick(PICK), pick16 = pat(rC.pick(PICK16)), chop = pat(rC.pick(CHOP)), arpSh = rC.pick(ARPS), arpRate = rC.pick([1, 1, 2]);
    const patFor = {};
    const strumChord = (part, inst, b0, s, d, notes, down, v, x) => notes.forEach((m, i) => add(part, inst, b0 + s, d, m, v * (down ? 1 - 0.04 * i : 0.9) * (0.92 + 0.14 * rC.float()), Object.assign({ dt: (down ? i : notes.length - 1 - i) * (inst === 'g_uke' ? 0.007 : 0.01) + rC.gauss() * 0.002, ring: RING[inst] || 0.3 }, x || {})));
    /** One bar of one chord instrument. */
    function comp(who, b, L, g, first) {
      const [inst, way] = who, b0 = b * 16, s = secOf[b], k = b - s.start, cs = cuts(b), quiet = !(drawn && drawn[b] > 0 && L > 2.1) && (s.flat ? L < 1.5 || s.type === 'C' || s.way === 'hook' : s.type === 'C' || s.type === 'intro' || L < 1.5), h = handover[s.index];
      const stop = h && h.way === 'stop' && k === s.bars - 1 ? 16 - h.len : 16, ring = { ring: RING[inst] || 0.25 }, v0 = g * (0.6 + 0.09 * Math.min(4, L));
      const guitar = ['g_ag', 'g_eg', 'g_nyl', 'g_jg', 'g_dg'].includes(inst);
      const rests = airy && s.bars > 3 && k % 4 === 3, strings = (c, from, pos, span) => { const v = fretted(GTR, c.pcs.length > 3 && pos === 0 ? c.pcs : c.pcs.slice(0, 4), c.root, from, pos, span); return v.length >= 3 ? v : T.voiceChord(c.triad, 62, null, 3); };
      if (way === 'hold') {
        for (const q of cs) {
          if (q.s0 >= stop) continue;
          if (q.s0 === 0 && k > 0 && hr === 2 && chordAt(b - 1, 8).sym === q.c.sym && (q.c.s === s) && !(drawn && drawn[b] !== drawn[b - 1])) { const last = ev.filter((e) => e.part === 'chords' && e.inst === inst && e.held && Math.abs(e.s + e.n - b0) < 0.6); if (last.length) { last.forEach((e) => { e.n += q.s1; e.d = tm(e.s + e.n) - tm(e.s); }); continue; } }
          voicing(inst, q.c).forEach((m, i) => add('chords', inst, b0 + q.s0, Math.min(q.s1, stop) - q.s0, m, v0 * (inst === 'c_vln' ? 0.85 : 0.9), SUS.has(inst) ? { held: true, atk: inst === 'ssaw' ? 0.03 : quiet ? 0.35 : 0.14, over: inst === 'ssaw' ? 0.03 : 0.22, br: L > 2.7 ? 1 : 0, x: [[0, 0.85], [0.5, 1], [1, 0.9]], div: i % 2 } : Object.assign({ held: true, dt: i * 0.012 }, ring)));
        }
        return;
      }
      if (way === 'ball') { // piano ballad: low octave, then broken chords
        for (const q of cs) {
          const lowN = 36 + mod12(q.c.root - 36), v = voicing(inst, q.c), per = L > 2.6 ? 2 : 2, order = L > 1.9 ? [0, 1, 2, 3, 2, 1, 2, 3] : [0, -1, 1, -1, 2, -1, 3, -1];
          add('chords', inst, b0 + q.s0, q.s1 - q.s0, lowN + (lowN < 38 ? 12 : 0), v0 * 0.72, ring); if (L > 2.5) add('chords', inst, b0 + q.s0, q.s1 - q.s0, lowN, v0 * 0.6, ring);
          for (let i = 0; i < (q.s1 - q.s0) / per; i++) { const z = order[i % 8]; if (z >= 0) { const e = add('chords', inst, b0 + q.s0 + i * per, q.s1 - q.s0 - i * per, v[Math.min(z, v.length - 1)], v0 * (i % 4 === 0 ? 0.72 : 0.56) * (0.93 + 0.14 * rC.float()), Object.assign({ dt: rC.gauss() * 0.007 }, ring)); if (rests && q.s0 + i * per > 10) e.dead = true; } }
        }
        return;
      }
      if (way === 'arp' || way === 'loop' && !guitar) {
        const rate = way === 'arp' ? (quiet ? 2 : arpRate) : 1, v = {};
        const seqs = way === 'arp' ? [...Array(16 / rate).keys()].map((i) => ({ s: i * rate, v: i % (4 / rate) ? 0.75 : 1 })) : loopRh.concat(L > 2.6 ? [{ s: 14, v: 0.6 }] : []);
        seqs.forEach((q, i) => {
          if (q.s >= stop) return;
          const c = (cs[1] && q.s >= 8 ? cs[1] : cs[0]).c, tones = v[c.sym] || (v[c.sym] = voicing(inst, c)), sh = way === 'arp' ? arpSh : loopShape;
          const m = tones[sh[(i + (way === 'arp' ? k * seqs.length : 0)) % sh.length] % tones.length], nx = i + 1 < seqs.length ? seqs[i + 1].s : 16;
          if (way === 'loop' && i === 0) { tones.forEach((t, z) => add('chords', inst, b0, 7, t, v0 * 0.72, Object.assign({ dt: z * 0.008 }, ring))); return; }
          const e = add('chords', inst, b0 + q.s, way === 'arp' ? rate * 1.1 : Math.max(2, nx - q.s), m, v0 * 0.8 * q.v * (0.9 + 0.18 * rC.float()), Object.assign({ br: L > 2.9 ? 2 : L > 1.9 ? 1 : 0 }, ring)); if (rests && way === 'arp' && q.s >= 12) e.dead = true;
        });
        return;
      }
      if (way === 'pick' || (way === 'loop' && guitar)) {
        const c0 = cs[0].c, busy = !quiet && first !== false && cx.feel !== 'lazy' && (cx.feel === 'afro' || cx.feel === 'trop');
        const list = busy ? pick16 : [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ s: i * 2, v: i % 4 === 0 ? 1 : 0.8 })).filter((q) => !quiet || q.s % 4 === 0 || q.s === 6 || q.s === 14);
        const high = first === false || inst === 'g_eg' ? 5 : 0;
        list.forEach((q, i) => { if (q.s >= stop) return; const c = (cs[1] && q.s >= 8 ? cs[1].c : c0), v = strings(c, high ? 1 : 0, high, 4), z = q.s === 0 ? 0 : pickA[((q.s >> 1) + (airy && k % 2 ? 4 : 0)) % 8], e = add('chords', inst, b0 + q.s, Math.min(8, 16 - q.s), v[Math.min(z, v.length - 1)], v0 * 0.86 * q.v * (0.9 + 0.18 * rC.float()), Object.assign({ dt: rC.gauss() * (fine && cx.feel === 'lazy' ? 0.007 : 0.003) }, ring)); if (rests && q.s > 10) e.dead = true; });
        return;
      }
      if (way === 'strum' || way === 'gypsy' || (guitar && way === 'four')) {
        const list = way === 'gypsy' ? [[0, 'D'], [4, 'D', 1], [8, 'D'], [12, 'D', 1]].concat(L > 2.4 ? [[14, 'U']] : []) : way === 'four' ? [[0, 'D'], [4, 'D', 1], [8, 'D'], [12, 'D', 1]] : quiet ? [[0, 'D'], [8, 'D']] : L > 2.6 ? strumB : strumA;
        list.forEach(([q, dir, chk], i) => {
          if (q >= stop) return;
          const c = (cs[1] && q >= 8 ? cs[1] : cs[0]).c, nx = i + 1 < list.length ? list[i + 1][0] : 16;
          const notes = inst === 'g_uke' ? voicing(inst, c) : strings(c, way === 'strum' ? 0 : 1, way === 'strum' ? 0 : 3, 4), use = dir === 'U' ? notes.slice(-3) : notes;
          strumChord('chords', inst, b0, q, way === 'strum' ? nx - q : 1.6, use, dir === 'D', v0 * (dir === 'D' ? (q % 8 === 0 ? 0.86 : 0.76) : 0.6) * (chk ? 1.1 : 1), way === 'strum' ? null : { ring: 0.12 });
        });
        return;
      }
      if (way === 'chop') { const top = (c) => strings(c, 2, 5, 4); chop.forEach((q) => { if (q.s >= stop || (quiet && q.v < 1)) return; const c = (cs[1] && q.s >= 8 ? cs[1] : cs[0]).c; strumChord('chords', inst, b0, q.s, q.v < 0.6 ? 0.35 : 1.3, top(c), q.s % 2 === 0, v0 * (q.v < 0.6 ? 0.42 : 0.8), { ring: 0.07 }); }); return; }
      if (way === 'mute') { const c0 = cs[0].c; for (let q = 0; q < 16; q += 2) { if (q >= stop) break; const c = cs[1] && q >= 8 ? cs[1].c : c0, r0 = 50 + mod12(c.root - 50), m = [r0, r0, r0 + (q % 8 === 6 ? 12 : 0), r0][(q >> 1) % 4]; add('chords', inst, b0 + q, 1, m, v0 * (q % 8 === 0 ? 0.95 : 0.74), { ring: 0.1 }); if (L > 2.5 && q % 8 === 0) add('chords', inst, b0 + q, 1, m + 7, v0 * 0.7, { ring: 0.1 }); } return; }
      if (way === 'power') {
        const full = L > 2.5; for (const g2 of cs) { const r0 = 40 + mod12(g2.c.root - 40), shape = r0 > 47 ? [r0 - 12 < 36 ? r0 : r0, r0 + 7] : [r0, r0 + 7, r0 + 12];
          if (full) { shape.forEach((m, i) => { add('chords', inst, b0 + g2.s0, Math.min(6, g2.s1 - g2.s0) - 0.2, m, v0 * 0.9, { ring: 0.12, div: 0 }); add('chords', inst, b0 + g2.s0, Math.min(6, g2.s1 - g2.s0) - 0.2, m, v0 * 0.85, { ring: 0.12, div: 1, dt: 0.012 }); if (g2.s1 - g2.s0 === 16) for (const [q, d] of k % 2 ? [[6, 4], [10, 2], [12, 4]] : [[6, 10]]) { if (q < stop) { add('chords', inst, b0 + q, d - 0.2, m, v0 * 0.86, { ring: 0.12, div: 0 }); add('chords', inst, b0 + q, d - 0.2, m, v0 * 0.82, { ring: 0.12, div: 1, dt: 0.011 }); } } }); }
          else for (let q = g2.s0; q < Math.min(stop, g2.s1); q += 2) shape.slice(0, 2).forEach((m) => { add('chords', inst, b0 + q, 0.9, m, v0 * (q % 8 === 0 ? 0.8 : 0.6), { ring: 0.05, div: 0 }); add('chords', inst, b0 + q, 0.9, m, v0 * (q % 8 === 0 ? 0.76 : 0.56), { ring: 0.05, div: 1, dt: 0.009 }); }); }
        return;
      }
      if (way === 'riff' && riff) { // the riff on a distorted guitar or a synth: accents as open fifths, the rest muted
        const list = riffAt(b).filter((q) => q.s < stop), dist = inst === 'g_dg', at0 = dist ? 40 : (SEAT[inst] || [62])[0] - 7;
        list.forEach((q, i) => {
          if (!dist && !q.acc) return;
          let nx = 16; for (let j = i + 1; j < list.length; j++) if (dist || list[j].acc) { nx = list[j].s; break; }
          const n = at0 + mod12(q.root - at0) + (q.deg > 9 ? q.deg - 12 : q.deg), len = q.acc ? Math.min((nx - q.s) * 0.9, 5) : 0.8, notes = q.acc ? (L > 2.4 || !dist ? [n, n + 7, n + 12] : [n, n + 7]) : [n, n + 7], v = v0 * (q.acc ? 0.9 : 0.62);
          notes.forEach((m) => { add('chords', inst, b0 + q.s, len, m, v, { ring: q.acc ? 0.1 : 0.04, div: 0, br: 2 }); if (dist) add('chords', inst, b0 + q.s, len, m, v * 0.94, { ring: q.acc ? 0.1 : 0.04, div: 1, dt: 0.01 }); });
        });
        return;
      }
      if (way === 'down') { // punk: every eighth a downstroke
        for (let q = 0; q < stop; q += 2) { const c = (cs[1] && q >= 8 ? cs[1] : cs[0]).c, r0 = 40 + mod12(c.root - 40), open = L > 2.35, v = v0 * (q % 4 === 0 ? 0.88 : 0.74) * (0.94 + 0.12 * rC.float()); (open ? [r0, r0 + 7, r0 + 12] : [r0, r0 + 7]).forEach((m) => { add('chords', inst, b0 + q, open ? 1.8 : 0.9, m, v, { ring: open ? 0.1 : 0.04, div: 0 }); add('chords', inst, b0 + q, open ? 1.8 : 0.9, m, v * 0.94, { ring: open ? 0.1 : 0.04, div: 1, dt: 0.011 }); }); }
        return;
      }
      if (way === 'boom') { // train beat: a bass note, then the chord, sixteen to the bar when it gets going
        for (let q = 0; q < stop; q += 1) {
          const c = (cs[1] && q >= 8 ? cs[1] : cs[0]).c, notes = strings(c, 0, 0, 4), odd = q % 4;
          if (odd === 0) add('chords', inst, b0 + q, 1.8, q % 8 === 0 ? notes[0] : notes[1] != null ? notes[1] : notes[0], v0 * 0.9, ring);
          else if (odd === 2) strumChord('chords', inst, b0, q, 1.4, notes.slice(-4), true, v0 * 0.8, { ring: 0.12 });
          else if (L > 2.2 && odd === 3) strumChord('chords', inst, b0, q, 0.9, notes.slice(-3), false, v0 * 0.46, { ring: 0.08 });
        }
        return;
      }
      if (way === 'bubble') { [2, 3, 6, 7, 10, 11, 14, 15].forEach((q) => { if (q < stop) { const v = voicing(inst, cs[0].c); (q % 4 === 2 ? v.slice(0, 1).map((m) => m - 12) : v).forEach((m) => add('chords', inst, b0 + q, 0.9, m, v0 * 0.62, { atk: 0.005, over: 0 })); } }); return; }
      // everything else strikes whole chords in a rhythm
      const bankP = COMP[way] || COMP.lazy, key = inst + way, draw = () => [rC.pick(bankP), rC.pick(bankP)].map((q) => q.split('|').map(pat)), P = marks ? marks.once('chords' + key, b, draw) : patFor[key] || (patFor[key] = draw());
      let hits = P[s.type === 'B' ? 1 : 0]; hits = hits[k % hits.length];
      if (quiet && !['skank', 'ska', 'off', 'charl', 'bossa', 'four'].includes(way)) hits = way === 'pulse' ? pat('x...x...x...x...') : pat('x...............');
      const short = { stab: 1.1, trop: 1.5, off: 1.2, skank: 0.8, ska: 0.8, funk: 1, pulse: 1.8, edm: 1.8, charl: 2.2 }[way];
      hits.forEach((q, i) => {
        if (q.s >= stop) return;
        const nx = i + 1 < hits.length ? hits[i + 1].s : 16, c = (cs[1] && q.s >= 7 ? cs[1] : q.s >= 14 && hr === 1 && rC.chance(0.7) && b + 1 < bars && secOf[b + 1] === s ? { c: chordAt(b + 1, 0) } : cs[0]).c;
        let v = guitar ? strings(c, 2, inst === 'g_nyl' || inst === 'g_jg' ? 2 : 5, 4) : voicing(inst, c);
        if (way === 'mont') { v = voicing(inst, c); v = i % 2 ? [v[i % v.length]] : [v[v.length - 1], v[v.length - 1] - 12]; }
        const len = quiet && !short ? 15 : short && !quiet ? Math.min(short, nx - q.s) : (nx - q.s) * 0.95;
        if (way === 'bossa') add('chords', inst, b0 + q.s, len, (i % 2 ? fretted([45], [c.pcs[2]], c.root, 1, 0, 11)[0] : 0) || 40 + mod12(c.root - 40), 0, {}).dead = true;
        v.forEach((m, z) => add('chords', inst, b0 + q.s, len, m, v0 * 0.82 * q.v * (0.93 + 0.12 * rC.float()), Object.assign({ dt: (guitar ? z * 0.007 : inst === 'c_piano' || inst === 'g_rho' ? z * (cx.feel === 'lazy' ? 0.009 : 0.002) : 0) + rC.gauss() * 0.003, br: L > 2.7 ? 2 : L > 1.8 ? 1 : 0 }, SUS.has(inst) ? { atk: 0.008, over: 0.02 } : { ring: short ? 0.12 : RING[inst] || 0.25 })));
        if (inst === 'c_piano' && ['push', 'pulse', 'trop', 'lazy'].includes(way) && i === 0 && L > 1.4 && pal.bass[0] !== 'g_up') add('chords', inst, b0, 8, 36 + mod12(c.root - 36) + 12, v0 * 0.5, ring);
      });
    }
    const compOn = (b) => { const s = secOf[b]; if (s.flat) return s.way !== 'hit' && !off(s, b - s.start, 'chords'); return !(s.type === 'intro' && s.bars > 1 && introWay === 'beat' && b - s.start < s.bars / 2); };
    const muteFirst = rS.chance(0.3); // some songs save the main chord part of the second verse for its second half
    for (let b = 0; b < bars; b++) {
      const s = secOf[b], k = b - s.start, L = level(b);
      mark(rC, 'chords' + b); if (marks) Object.assign(memory, kept('voices' + b, Object.assign({}, memory)));
      if (s.flat) {
        if (!compOn(b)) continue;
        // thin verses keep one chord instrument, instrumentals and choruses bring in the second
        comp(pal.comp, b, L, 0.94, true);
        if (pal.comp2 && L > 2.42) comp(pal.comp2, b, L, 0.72, false);
        if ((s.type === 'C' || s.way === 'hook' || s.way === 'slow' || L > 3.45) && !['pad', 'choir', 'ssaw'].includes(pal.comp2 && L > 2.42 ? pal.comp2[0] : '') && pal.comp[1] !== 'hold') comp(pal.pad, b, L, L < 2 ? 0.62 : 0.5, false);
        continue;
      }
      if (compOn(b) && !(muteFirst && s.type === 'A' && s.occ === 1 && s.bars >= 8 && k < 4 && pal.comp2)) comp(pal.comp, b, L, 0.94, true);
      if (pal.comp2 && (L > 2.42 || (muteFirst && s.type === 'A' && s.occ === 1))) comp(pal.comp2, b, L, 0.72, false);
      if ((s.type === 'C' || (s.type === 'intro' && s.bars > 1) || L > 3.35) && !['pad', 'choir', 'ssaw'].includes(pal.comp2 && L > 2.42 ? pal.comp2[0] : '') && pal.comp[1] !== 'hold') comp(pal.pad, b, L, s.type === 'C' || s.type === 'intro' ? 0.62 : 0.5, false);
    }

    // ================================================================== melody
    const rM = R('melody', 'melody'), tune = [];
    const hooks = {};
    const hookFor = (type, who, dens) => {
      const id = type + who + dens;
      if (hooks[id]) return hooks[id];
      const [, lo, hi] = WHO[who], s = sections.find((x) => x.type === type) || sections[0], r = new RNG(seed + '.' + (rs.melody || 0), 'band/hook/' + (type === 'B' ? 'B' : 'A') + who);
      const list = [...Array(8).keys()].map((k) => (st0) => { const c = chordAt(s.start + (k % s.bars), st0); return { pcs: c.pcs.length > 4 ? c.pcs.slice(0, 4) : c.pcs, scale: penta(c) }; });
      return (hooks[id] = writeHook(r, { bars: list, lo, hi, feel: cx.feel, dens, big: type === 'B', keyPc: mod12(keyPc + s.shift), scale: null }));
    };
    const usePenta = ['hip', 'afro', 'house', 'riff', 'edm'].includes(cx.feel) || rM.chance(0.35);
    const PENTA = minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
    /** A note, moved as little as it takes to be one of these. */
    const bent = (m, ok) => { if (!ok.includes(mod12(m))) for (const d of [1, -1, 2, -2, 3, -3]) if (ok.includes(mod12(m + d))) return m + d; return m; };
    function penta(c) { return usePenta && mode !== 'phrygian' && !th ? [...new Set(PENTA.map((p) => mod12(keyPc + c.s.shift + p)).concat(c.triad))].filter((p) => c.scale.includes(p)) : c.scale; }
    /** Play notes on an instrument: legato and swells for blown and bowed ones, natural ringing for the rest. */
    function sing(who, notes, gain, o = {}) {
      const [inst, , , held] = WHO[who], part = o.part || 'melody';
      notes.forEach((n, i) => {
        mark(rM, 'note' + part + inst + (o.div ? 'd' : '') + (o.far ? 'f' : '') + n.s);
        const nx = notes[i + 1], gap = nx ? nx.s - n.s : 8, m = n.m + (o.up || 0), len = held ? Math.min(gap * 0.97, n.end ? Math.min(n.d, 7) : n.d) : inst === 'vox' ? Math.min(gap, n.d, 5) : Math.min(gap, n.d);
        const v = gain * (0.72 + (n.s % 16 === 0 ? 0.1 : n.s % 4 === 0 ? 0.05 : 0) + (n.top ? 0.1 : 0)) * (0.94 + 0.12 * rM.float()) * (n.soft ? 0.8 : 1);
        const x = { dt: (o.dt || 0) + rM.gauss() * (cx.feel === 'edm' || cx.feel === 'riff' ? 0.001 : 0.006) };
        if (held) { const long = len > 4; Object.assign(x, { atk: inst === 'ssaw' || inst === 'org' || inst === 'slead' ? 0.012 : 0.03, over: nx && gap <= n.d + 0.1 ? 0.05 : 0.02, leg: i > 0 && notes[i - 1].s + notes[i - 1].d >= n.s && !['ssaw', 'org'].includes(inst), br: 1, x: long ? [[0, 0.8], [0.35, 1], [1, 0.72]] : [[0, 0.95], [1, 0.85]] }); }
        else { x.ring = RING[inst] || 0.3; x.br = 2; }
        if (o.div) x.div = 1;
        if (o.far) x.far = true;
        if (cx.trem && !held && len >= 3 && !o.far) { for (let z = 0; z < Math.floor(len); z++) add(part, inst, n.s + z, 0.95, m, v * (z % 2 ? 0.74 : z % 4 ? 0.84 : 0.95) * (z && z > len - 3 ? 0.9 : 1), Object.assign({}, x, { ring: 0.12, dt: (o.dt || 0) + rM.gauss() * 0.002 })); return; }
        add(part, inst, n.s, Math.max(0.6, len), m, v, x);
      });
    }
    const busyAt = new Uint8Array(total + 32), said = {}; // said: where verse and chorus first have their tune
    // plucked and struck instruments repeat the long notes of a borrowed tune in the rhythm of the style
    const strikes = th && ['rush', 'dance', 'groove', 'pop'].includes(cx.kind) ? R('strikes').pick([[0, 3, 6], [0, 6], [0, 3, 6, 10], [0, 4, 6], [0, 6, 8]]) : null;
    for (const s of sections) {
      mark(rM, 'tune' + s.index);
      const full = s.type === 'B' || cx.verse === 'full' || verse === 'half';
      let who = s.type === 'B' ? pal.B : s.type === 'A' && s.occ % 2 ? pal.A2 : pal.A, dens = cx.dens * (s.type === 'B' ? 1 : cx.verse === 'full' ? 0.85 : 0.6);
      const hookIn = s.way === 'hook', chorus = s.type === 'B' || hookIn;
      if (s.flat && s.type !== 'outro') {
        if ((s.tag === 'P' && !s.set) || (s.type === 'intro' && !hookIn) || off0(s, 0, 'tune')) continue; // openings, build-ups and instrumentals leave the tune out
        if (hookIn) { who = pal.B; dens = cx.dens; }
        else if (s.type === 'C') { dens = Math.min(0.42, cx.dens); who = pal.A2; }
        else if (s.type === 'A' && cx.verse !== 'full') dens = Math.min(dens, s.tag === 'v' || verse === 'none' ? 0.34 : 0.44);
      } else if (s.type === 'intro') { if (introWay !== 'hook' || s.bars < 2) continue; dens = cx.dens * 0.7; who = pal.A; }
      else if (s.type === 'outro') { if (s.bars < 2) continue; dens = Math.min(0.38, cx.dens); who = pal.A; }
      else if (s.type === 'C') { dens = Math.min(0.42, cx.dens); who = pal.A2; }
      else if (s.type === 'A' && !full) { if (verse === 'none' && s.occ === 0 && (s.start + s.bars) * barSec < 17 && arcName !== 'flat' && !tunes.A) continue; dens = Math.min(dens, 0.36); }
      const id = chorus ? 'B' : 'A', lentTune = tunes[id], calm = s.type === 'C' || s.type === 'outro'; // calm: only the main notes of a borrowed tune
      const hk = lentTune ? MG.THEME.place(calm ? lentTune.filter((n) => n.strong) : lentTune, WHO[who].slice(1, 3), chorus ? 0.55 : 0.42) : hookFor(id, who, Math.round(clamp(dens + eShift * 0.3, 0.15, 1) * 20) / 20), notes = [];
      const loop = lentTune ? th.bars : 8, begun = lentTune ? s.from : s.sung || 0, locked = lentTune && lent && s.type !== 'C'; // locked: tune and chords come from the same bars of the same song
      if (!said[id] && !calm) said[id] = { s, hk };
      const h = handover[s.index], [, lo2, hi2] = WHO[who], tw = [...Array(s.bars)].map(() => rM.int(1, 3));
      for (let k = 0; k < s.bars; k++) {
        if (verse === 'half' && cx.verse !== 'full' && s.type === 'A' && s.occ === 0 && !s.flat && !lentTune && s.bars >= 8 && k < s.bars / 2 && (s.start + s.bars / 2) * barSec < 17) continue;
        mark(rM, 'tune' + s.index + '/' + k);
        if (drawn && off(s, k, 'tune')) continue;
        for (const n of hk) {
          if (n.k !== (((k + begun) % loop) + loop) % loop) continue;
          const c = chordAt(s.start + k, n.st), abs = (s.start + k) * 16 + n.st;
          if (h && h.way === 'stop' && k === s.bars - 1 && n.st >= 16 - h.len) continue;
          let m = lentTune ? n.m + s.shift : n.m + (s.shift && !sections[0].shift ? s.shift : 0) - ((sections.find((x) => x.type === (chorus ? 'B' : 'A')) || s).shift || 0);
          // the hook repeats, and bends to the chord underneath it
          if (!locked) m = bent(m, n.strong ? c.pcs : penta(c));
          // a hook that comes back is never played exactly the same way twice in a row
          const again = k + (s.sung || 0) >= loop || s.occ > (cx.verse === 'full' ? 0 : 1) || (s.type === 'B' && s.occ > 0), turnBar = k % 4 === 3 || k % 8 === 6;
          let len = n.d;
          if (again && turnBar && tw[k] !== 1 && !lentTune) {
            const z = c.pcs, q = m + (tw[k] === 2 ? 1 : -1) * rM.pick([3, 4, 5]);
            if (n.end || rM.chance(0.4)) { let b0 = null; for (let y = lo2; y <= hi2; y++) if (z.includes(mod12(y)) && y !== m && (b0 === null || Math.abs(y - q) < Math.abs(b0 - q))) b0 = y; if (b0 !== null) m = b0; }
          } else if (again && !n.strong && rM.chance(lentTune ? 0.06 : 0.14)) continue;
          else if (again && n.d >= 4 && !n.end && rM.chance(0.22)) { // a passing note on the way to the next one
            const sc = penta(c), up = rM.chance(0.5) ? 1 : -1; let y = m + up; while (!sc.includes(mod12(y)) && Math.abs(y - m) < 4) y += up;
            if (sc.includes(mod12(y)) && y >= lo2 && y <= hi2) { len = n.d - 2; notes.push({ s: abs, d: len, m, k }); notes.push({ s: abs + len, d: 2, m: y, end: false, k }); continue; }
          }
          notes.push({ s: abs, d: len, m, end: n.end, k });
        }
      }
      notes.forEach((n, i) => { n.d = Math.min(n.d + (n.end ? 2 : 0) + (lentTune && calm ? 4 : 0), i + 1 < notes.length ? notes[i + 1].s - n.s : lentTune ? 28 : 14); });
      if (lentTune && strikes && !WHO[who][3]) for (const n of notes.splice(0)) { // one long note becomes a few short ones
        const at = n.d * stepSec > 0.7 && n.d > 4 ? [0, 8, 16, 24].flatMap((x) => strikes.map((q) => x + q)).filter((q) => q < n.d - 1) : [0];
        at.forEach((q, i) => notes.push(Object.assign({}, n, { s: n.s + q, d: (i + 1 < at.length ? at[i + 1] : n.d) - q, soft: i > 0 })));
      }
      const top = kept('top' + s.index, Math.max(...notes.map((n) => n.m))); notes.forEach((n) => { n.top = n.m === top; for (let q = Math.floor(n.s); q < n.s + n.d && q < total; q++) busyAt[q] = 1; });
      const g = hookIn ? 0.86 : s.type === 'intro' || s.type === 'outro' ? 0.66 : s.type === 'C' ? 0.72 : s.type === 'A' ? 0.82 : 0.92;
      sing(who, notes, g); tune.push(...notes);
      // the last chorus is doubled: an octave away, or by the answering instrument
      const both = (b) => (s.flat ? (s.tag === 'X' && more(b) > -0.8) || s.lv + more(b) > 3.55 : s.lv + more(b) > 3.15), twice = !drawn ? (both(s.start) ? notes : []) : notes.filter((n) => both(Math.min(bars - 1, Math.floor(n.s / 16))));
      if (s.type === 'B' && (drawn ? twice.length : both(s.start))) {
        const [i2, lo2, hi2] = WHO[pal.ans]; const mean = notes.reduce((a, n) => a + n.m, 0) / Math.max(1, notes.length); let up = 0; while (mean + up < lo2) up += 12; while (mean + up > hi2) up -= 12;
        if (i2 !== WHO[who][0]) sing(pal.ans, twice, 0.5, { up, dt: 0.004, div: true }); else if (mean + 12 <= WHO[who][2] + 4) sing(who, twice, 0.45, { up: 12, dt: 0.006, div: true });
      }
    }
    // answers in the gaps of the tune
    const rR = R('answer', 'melody'), [, aLo, aHi] = WHO[pal.ans], reply = rR.pick([[0, 2, 4], [0, 1, 2, 4], [0, 3, 6], [0, 2], [0, 1, 2, 3, 6]]), dirR = rR.pick([1, -1]);
    for (let b = 0; b < bars; b++) {
      mark(rR, 'answer' + b); mark(rM, 'answered' + b);
      const s = secOf[b], k = b - s.start; if (level(b) < 2.05 || k % 2 === 0 || s.type === 'outro' || rR.chance(0.25) || (s.flat && (s.type === 'intro' || s.tag === 'P' || off(s, k, 'extras') || none(s, 'tune')))) continue;
      const from = b * 16 + 8; let free = true; for (let q = from; q < from + 7; q++) if (busyAt[q]) free = false;
      const h = handover[s.index]; if (!free || (h && h.way === 'stop' && k === s.bars - 1)) continue;
      const c = chordAt(b, 8), tones = []; for (let m = aLo + 2; m <= aHi - 2; m++) if (c.triad.includes(mod12(m)) || (c.pcs[4] != null && mod12(m) === c.pcs[4])) tones.push(m);
      let i = dirR > 0 ? rR.int(0, Math.max(0, tones.length - 4)) : rR.int(Math.min(3, tones.length - 1), tones.length - 1);
      const n = reply.map((q, z) => ({ s: from + q, d: z + 1 < reply.length ? reply[z + 1] - q : 4, m: tones[clamp(i + z * dirR, 0, tones.length - 1)], end: z === reply.length - 1 }));
      sing(pal.ans, n, 0.55, { far: true }); n.forEach((x) => tune.push(x));
    }

    // ================================================================== extras: colour, movement and transitions
    const rE = R('extras', 'extras'), ear = new Set(cx.ear);
    if (rs.extras) ear.add(rE.pick(['spark', 'tex', 'arp', 'swell'].filter((x) => !ear.has(x)))); // another take brings in one more colour
    if (ear.has('vinyl')) add('extras', 'vinyl', 0, total + 16, 60, 0.4 * Math.max(0.5, cx.lofi), { atk: 0.3, over: 0.5 });
    if (ear.has('tex') || rE.chance(0.25)) for (let b = 0; b < bars; b += hr) {
      mark(rE, 'colour' + b);
      const s = secOf[b], L = level(b); if (!(s.type === 'C' || (s.type === 'intro' && !s.flat) || s.type === 'outro' || L < 2.3) || off(s, b - s.start, 'extras') || s.way === 'hit') continue;
      const c = chordAt(b, 0), n = Math.min(hr, bars - b); [c.triad[0], c.triad[2]].forEach((pc, i) => add('extras', 'tex', b * 16, n * 16, 60 + mod12(pc - 60) + (i ? 12 : 0), 0.5, { atk: 0.7, over: 0.6 }));
    }
    mark(rE, 'arp');
    if (ear.has('arp') && rE.chance(0.75)) { // a quiet synth line running underneath the choruses
      const sh = rE.pick(ARPS), rate = rE.pick([1, 1, 2]), inst = rE.pick(['seq', 'seq', 'pluck']);
      for (let b = 0; b < bars; b++) { const s = secOf[b], L = level(b); if (none(s, 'extras') || (s.type !== 'B' && !(s.type === 'A' && (s.flat ? s.tag === 'I' : s.occ) && L > 2.3))) continue; for (let i = 0; i < 16 / rate; i++) { const c = chordAt(b, i * rate), v = T.voiceChord(c.triad, 74, null, 3).concat([]), m = v[sh[(i + b * 16) % sh.length] % v.length]; const h = handover[s.index]; if (h && h.way === 'stop' && b - s.start === s.bars - 1 && i * rate >= 16 - h.len) continue; add('extras', inst, b * 16 + i * rate, rate, m, (i % 4 ? 0.34 : 0.46), { br: L > 3 ? 1 : 0, ring: 0.1 }); } }
    }
    if (ear.has('spark')) for (const s of sections) for (let k = 3; k < s.bars; k += 4) { if (rE.chance(0.4) || s.type === 'outro' || none(s, 'extras')) continue; const b = s.start + k, c = chordAt(b, 8), base = 84 + mod12(c.pcs[rE.int(0, 2)] - 84); [0, 3, 6].forEach((q, i) => add('extras', 'sigp', b * 16 + 8 + q, 6, i === 1 ? 84 + mod12(c.triad[2] - 84) : base, 0.4 - 0.08 * i, { ring: 2, far: true })); }
    sections.forEach((s, i) => {
      if (!i || s.run) return;
      if (s.tag === 'Z' ? !sections[i + 1] || ear.size === 0 : sections[i - 1].tag === 'Z') return; // before a pause the riser ends at the pause
      const p = sections[i - 1], up = (s.tag === 'Z' ? sections[i + 1].lv + more(sections[i + 1].start) : s.lv + more(s.start)) - p.lv - more(s.start - 1), t = tm(s.start * 16);
      if (up > 0.5 && ear.has('riser') && (s.type === 'B' || s.tag === 'Z')) { const len = Math.min(4, p.bars) * barSec; ev.push({ part: 'extras', inst: 'rise', t: Math.max(0, t - len), d: len, m: Math.round(len * 10), v: 0.5, s: 0 }); }
      if (up > 0.5 && (ear.has('swell') || ear.has('riser')) && p.bars * barSec > 4) ev.push({ part: 'extras', inst: barSec > 2 ? 'swell4' : 'swell2', t, d: 0, m: 0, v: 0.42 + 0.06 * s.lv, land: true, s: s.start * 16 });
      if (ear.has('runs') && s.type === 'B' && !none(s, 'extras')) { const c = chordAt(s.start, 0), m0 = 72 + mod12(c.root - 72); for (let q = 0; q < 8; q++) { const n = c.scale.map((x) => mod12(x - c.root)).sort((a, b) => a - b); add('extras', 'c_vln', s.start * 16 - 4 + q * 0.5, 0.6, m0 - 12 + n[q % 7] + (q > 6 ? 12 : 0), 0.4 + 0.04 * q, { atk: 0.02 }); } }
    });

    for (let b = 1, from = 0; drawn && b < bars; b++) { // the same where a curve climbs inside a section
      if (!climbs(b)) { if (secOf[b] !== secOf[b - 1] || drawn[b] !== drawn[b - 1]) from = b; continue; }
      const step = drawn[b] - drawn[b - 1], len = Math.min(4, b - from) * barSec; from = b;
      if (step >= 3 && ear.has('riser')) ev.push({ part: 'extras', inst: 'rise', t: Math.max(0, tm(b * 16) - len), d: len, m: Math.round(len * 10), v: 0.5, s: 0 });
      if (step >= 2 && (ear.has('swell') || ear.has('riser'))) ev.push({ part: 'extras', inst: barSec > 2 && len > 2 ? 'swell4' : 'swell2', t: tm(b * 16), d: 0, m: 0, v: clamp(0.42 + 0.06 * level(b), 0, 0.7), land: true, s: b * 16 });
    }

    // ================================================================== openings of their own
    const open = sections[0];
    if (open.way === 'hit') { // the whole band strikes a short rhythm, then leaves a gap before the song starts
      const r = R('opening'), c = chordAt(open.bars, 0), pats = [[0, 3, 6], [0], [0, 6], [0, 2, 6], [0, 8], [0, 3, 6, 10], [0, 6, 12], [0, 4, 6, 10]], one = pats[open.sub % pats.length], two = r.chance(0.5) ? one : r.pick(pats), pick = open.sub % 2 === 1;
      const band = [pal.comp[0]].concat(pal.comp2 && pal.comp2[0] !== pal.comp[0] ? pal.comp2[0] : []);
      for (let b = 0; b < open.bars; b++) {
        const p = b % 2 ? two : one, room = pick && b === open.bars - 1 ? 12 : 16;
        p.filter((q) => q < room).forEach((q, i, l) => {
          const s0 = b * 16 + q, last = i === l.length - 1, d = last ? Math.min(7, (room - q) * 0.8) : (l[i + 1] - q) * 0.72, v = i && !last ? 0.84 : 1;
          if (cx.drum[0] !== 'none') { D('k', s0, v); D('s', s0, 0.9 * v); if (last || !i) D('x', s0, 0.78 * v); }
          add('bass', bi, s0, d, bn(c.root), 0.9 * v, SUS.has(bi) ? { atk: 0.006, over: 0.03, br: 1 } : { br: 1, ring: 0.12 });
          band.forEach((inst, z) => { const notes = inst === 'g_dg' ? [40 + mod12(c.root - 40), 47 + mod12(c.root - 40), 52 + mod12(c.root - 40)] : ['g_ag', 'g_eg', 'g_nyl', 'g_jg'].includes(inst) ? fretted(GTR, c.triad, c.root, 1, 0, 4) : voicing(inst, c); notes.forEach((m, j) => add('chords', inst, s0, d, m, (z ? 0.6 : 0.82) * v, SUS.has(inst) ? { atk: 0.006, over: 0.03, br: 2 } : { ring: last ? RING[inst] || 0.3 : 0.08, br: 2, dt: j * 0.002 })); });
          if (open.sub % 3 === 0) { const [inst, lo, hi, held] = WHO[pal.B]; let m = null; for (let y = lo; y <= hi; y++) if (mod12(y) === c.root && (m === null || Math.abs(y - (lo + hi) / 2) < Math.abs(m - (lo + hi) / 2))) m = y; if (m !== null) add('melody', inst, s0, d, m, 0.8 * v, held ? { atk: 0.01, over: 0.03, br: 1 } : { ring: 0.2, br: 2 }); }
        });
        if (room < 16 && cx.drum[0] !== 'none') r.pick([['s', 's', 't1', 't2'], ['s', '', 's', 's'], ['t1', 't1', 't2', 't2'], ['s', 's', 's', 's']]).forEach((q, i) => { if (q) D(q, b * 16 + 12 + i, 0.55 + 0.12 * i); });
      }
    } else if (open.way === 'tease') song.sweep = [[0, 260 + 40 * (open.sub % 5)], [tm(open.bars * 16), 9000]]; // heard through a wall, then the door opens

    // ---------------- silence before a drop: everything still sounding is cut
    for (const h of handover) if (h && h.way === 'stop') {
      const a = tm(h.at - h.len), z = tm(h.at) - 0.03;
      for (const e of ev) { if (e.inst === 'vinyl' || e.land || e.inst === 'rise') continue; if (e.t >= a - 0.012 && e.t < z && (e.part !== 'drums' || e.role !== 's')) e.dead = true; else if (e.t < a && e.d && e.t + e.d > a) { e.d = Math.max(0.05, a - e.t); e.ring = Math.min(e.ring || 0.1, 0.12); e.over = 0; } }
    }

    // ---------------- pauses: everything stops dead, so that one line can be heard
    for (const s of sections) {
      if (s.tag !== 'Z') continue;
      const a = tm(s.start * 16), z = tm((s.start + s.bars) * 16), s0 = s.start * 16, len = s.bars * 16, key = mod12(keyPc + s.shift), nx = sections[s.index + 1];
      for (const e of ev) { if (e.inst === 'vinyl' || e.land || e.inst === 'rise') continue; if (e.t >= a - 0.03 && e.t < z - 0.03) e.dead = true; else if (e.t < a && e.d && e.t + e.d + Math.max(e.over || 0, e.ring || 0) > a) { e.d = Math.max(0.05, Math.min(e.d, a - 0.01 - e.t)); e.ring = Math.min(e.ring || 0.1, 0.12); e.over = 0; } }
      if (s.stop === 0) { // one last blow
        if (cx.drum[0] !== 'none') { D('k', s0, 1); D('x', s0, 0.6); if (!s.sub || s.sub % 3) D('s', s0, 0.8); }
        add('bass', bi, s0, Math.min(8, len * 0.5), bn(key), 0.9, SUS.has(bi) ? { atk: 0.006, over: 0.1, br: 1, x: [[0, 1], [1, 0.2]] } : { br: 1, ring: 0.4 });
        const low = 24 + mod12(key - 24); [low, low + 12, low + 19].forEach((m, i) => add('chords', 'c_piano', s0, len * 0.6, m, i > 1 ? 0.5 : 0.8, { ring: 1.6 }));
      } else if (s.stop === 2) for (let q = 0; q < len; q += 4) D(s.sub % 2 ? 'r' : 'h', s0 + q, q % 8 ? 0.3 : 0.42); // the clock goes on alone
      else if (s.stop === 3) add('melody', WHO[pal.ans][0], s0, len * 0.6, (() => { const [, lo, hi] = WHO[pal.ans]; let m = hi - 6; while (mod12(m) !== mod12(key + (s.sub % 2 ? 7 : 0)) && m > lo) m--; return m; })(), 0.6, { ring: 1.6, far: true, br: 1 }); // a single note hangs in the air
      if (s.stop === 1 && nx && cx.drum[0] !== 'none') ['s', 's', 't1', 't2'].forEach((q, i) => D(kit[q] ? q : 's', s0 + len - 4 + i, 0.5 + 0.12 * i)); // the drummer brings everybody back
    }

    // ---------------- the weight goes away for a moment, so that it can come back: kick and bass leave one or two seconds before a big part
    if (heavy && G.fill !== 'none' && cx.kind !== 'bed' && cx.kind !== 'soft') {
      const rW = R('weight'), LOWS = new Set(['k', 'cj', 'bd', 'tk']), some = [4, 6, 8, 12, 16].filter((n) => n * stepSec > 0.85 && n * stepSec < 2.5), gone = [];
      sections.forEach((s, i) => {
        const h = handover[i], nx = sections[i + 1]; mark(rW, 'gap' + i);
        const now = rW.chance(0.6), len = rW.pick(some.length ? some : [4]), inner = rW.chance(0.45), small = rW.pick([2, 4, 4]);
        if (s.set || s.tag === 'Z' || s.type === 'intro' || s.type === 'outro' || (h && (h.way === 'stop' || h.way === 'roll'))) return;
        const up = nx && nx.tag !== 'Z' && (nx.type === 'B' || nx.lv - s.lv > 0.4);
        if (up && now) gone.push([(s.start + s.bars) * 16 - Math.min(len, s.bars * 8), (s.start + s.bars) * 16]);
        if (s.bars >= 8 && inner && level(s.start + 3) > 1.9) gone.push([(s.start + 4) * 16 - small, (s.start + 4) * 16]);
      });
      for (const [a, z] of gone) { const t0 = tm(a), t1 = tm(z); for (const e of ev) { if (e.dead || (e.part !== 'bass' && !(e.part === 'drums' && LOWS.has(e.role)))) continue; if (e.t >= t0 - 0.012 && e.t < t1 - 0.02) e.dead = true; else if (e.part === 'bass' && e.t < t0 && e.t + e.d > t0) { e.d = Math.max(0.05, t0 - e.t); e.ring = Math.min(e.ring || 0.1, 0.1); e.over = 0; } } }
    }

    // ================================================================== ending
    if (ending !== 'fade') {
      const s = sections[sections.length - 1], key = mod12(keyPc + s.shift), L = (s.set ? s.lv1 : Math.max(1.4, s.lv)) + more(bars - 1), hit = ending === 'stinger', near = s.set && !hit ? clamp(0.5 + 0.17 * (s.lv1 + more(bars - 1)), 0.6, 1) : !hit && more(bars - 1) < 0 ? clamp(1 + 0.15 * more(bars - 1), 0.6, 1) : 1, soft = hit ? 1 : 0.72 * near, len = hit ? 5 : Math.max(4, ((tail - 0.7) / stepSec));
      const rich = pal.comp && (lent ? lent.rich : /9|7/.test(progA.join())), fin = { root: key, triad: [key, mod12(key + (minor ? 3 : 4)), mod12(key + 7)], pcs: null, sym: 'end' };
      fin.pcs = rich ? fin.triad.concat(minor ? mod12(key + 10) : mod12(key + 11), mod12(key + 2)) : fin.triad;
      if (rich && !minor) fin.pcs = [key, mod12(key + 4), mod12(key + 7), mod12(key + 11), mod12(key + 2)];
      const plays = (what) => !none(s, what) || settings.ending === 'stinger'; // a given song ends with those who play in its last section
      const inst = pal.comp[0];
      if (!plays('chords')) { /* they are silent on the picture */ }
      else if (inst === 'g_uke' || ['g_ag', 'g_nyl', 'g_eg', 'g_jg', 'g_dg'].includes(inst)) strumChord('chords', inst, total, 0, len, inst === 'g_uke' ? voicing(inst, fin) : inst === 'g_dg' ? [40 + mod12(key - 40), 47 + mod12(key - 40), 52 + mod12(key - 40)] : fretted(GTR, fin.triad, key, 0, 0, 4), true, 0.8 * soft, { ring: hit ? 0.4 : 1.6 });
      else voicing(inst, fin).forEach((m, i) => add('chords', inst, total, len, m, 0.76 * soft, SUS.has(inst) ? { atk: 0.02, over: 0.2, br: 1, x: [[0, 1], [1, hit ? 0.6 : 0.1]] } : { dt: hit ? 0 : i * 0.03, ring: hit ? 0.5 : 2.5 }));
      if (cx.drum[0] !== 'none' && plays('drums')) { if (L > 1.2 || hit) D('k', total, hit ? 1 : 0.7 * near); if (hit || (L > 2 && G.fill !== 'light')) D('x', total, hit ? 0.95 : 0.5); if (hit) D('s', total, 0.9); }
      const bm = bn(key); if (plays('bass')) add('bass', bi, total, hit ? 4 : Math.min(len, 14), bm, 0.8 * soft, SUS.has(bi) ? { atk: 0.02, over: 0.2, x: [[0, 1], [1, 0.1]] } : { ring: 0.5 });
      const lastN = tune[tune.length - 1], who = pal.A; if (lastN && plays('tune')) { const [, lo, hi, held] = WHO[who]; let m = null; for (let q = lo; q <= hi; q++) if (mod12(q) === key && (m === null || Math.abs(q - lastN.m) < Math.abs(m - lastN.m))) m = q; if (m !== null) add('melody', WHO[who][0], total, held ? len * 0.8 : len, m, 0.7 * soft, held ? { atk: 0.03, over: 0.2, br: 1, x: [[0, 0.9], [1, 0.1]] } : { ring: 2, br: 2 }); }
    }

    // everybody plays harder in the chorus than in the verse; the tune keeps most of its strength
    for (const e of ev) {
      if (e.dead || e.land || e.t >= song.endT - 0.05 || e.inst === 'rise' || e.inst === 'vinyl') continue;
      const b = clamp(Math.floor(((e.s || 0) + 0.01) / 16), 0, bars - 1), s = secOf[b], d = drawn ? drawn[b] : 0;
      if (!d && (!s.flat || s.touch === 1)) continue;
      const f = (!s.flat ? 1 : s.tag === 'P' ? lerp(s.touch, 1, clamp((e.s / 16 - s.start) / s.bars, 0, 1)) : s.touch) * (d ? clamp(1 + 0.045 * d, 0.7, s.flat ? Math.max(1, 1.04 / s.touch) : 1.1) : 1);
      e.v = clamp(e.v * (e.part === 'melody' ? 1 - (1 - f) * 0.4 : f), 0.04, 1);
    }

    arrange(ev, tune, tm);
    if (fine) {
      touch(ev, secOf, kept, airy);
      const lead = ['riff', 'down', 'power'].includes(pal.comp[1]);
      const set = kept('balance', balance(ev, secOf, lead)); // changing the energy of one place leaves the balance of the song alone
      for (const e of ev) { if (e.part !== 'melody' && e.part !== 'chords') continue; const s = secOf[clamp(Math.floor((e.s + 0.01) / 16), 0, bars - 1)], g = (set[s.type] || set.all)[e.part]; if (g) e.lv = db(g); }
      song.fine = true;
      if (cx.kind === 'soft') { song.mix = Object.assign({}, song.mix, { drums: (song.mix.drums || 0) + 3 }); for (const e of ev) if (e.inst === 'shk' || e.inst === 'tambs') e.v *= 0.74; } // the frame drum of calm songs was hardly there; the shaker was, and stays where it is
    }
    if (heavy) {
      song.heavy = true; song.dip = { groove: 0.72, dance: 0.66, rush: 0.62, pop: 0.6, tease: 0.6, bed: 0.45, soft: 0.3 }[cx.kind] || 0.6;
      if (clear) {
        song.clear = true; song.dip = { groove: 0.86, dance: 0.84, rush: 0.84, pop: 0.8, tease: 0.8, bed: 0.62, soft: 0.4 }[cx.kind] || 0.8;
        // kicks that come quickly are short, so that every one of them is a boom of its own
        const at = ev.filter((e) => e.role === 'k' && !e.dead).map((e) => e.t).sort((a, b) => a - b), apart = at.slice(1).map((t, i) => t - at[i]).filter((x) => x > 0.12).sort((a, b) => a - b), usual = apart.length ? apart[Math.floor(apart.length * 0.3)] : 1;
        song.tight = Math.round(clamp((usual * (usual < 0.56 ? 0.3 : 0.35)) / 0.24, 0.45, 1) * 20) / 20;
        song.thin = ['roll', 'edm', 'pulse', 'r8', 'ride', 'rumble', 'oct'].includes(line) ? 8 : ['dance', 'rush'].includes(cx.kind) ? 5 : 0; // dB: where kicks are close together, the bass leaves the deep end to them
      }
      if (['groove', 'dance'].includes(cx.kind)) song.drive = Math.max(1, song.drive || 0); else if (cx.kind === 'pop') song.drive = Math.max(0.6, song.drive || 0);
      const edge = clear && EDGE[cx.drum[1]];
      if (edge) for (const e of ev.filter((x) => edge[x.role] && x.part === 'drums' && !x.dead)) ev.push(Object.assign({}, e, { inst: edge[e.role][0], role: 'u', m: 0, br: 0, v: clamp(e.v * Math.pow(edge[e.role][1], 1 / 1.4), 0.05, 1) }));
      if (kit.u) for (const e of ev.filter((x) => x.role === 'k' && !x.dead)) ev.push(Object.assign({}, e, { inst: 'kun', role: 'u', m: deep, br: e.v > 0.86 ? 0 : 1 + (Math.floor(e.s) % 2), v: clamp(e.v * kit.u, 0.05, 1) }));
    }
    const parts = settings.parts || {};
    song.kickTimes = ev.filter((e) => e.role === 'k' && !e.dead).map((e) => e.t).sort((a, b) => a - b);
    song.events = ev.filter((e) => !e.dead && parts[e.part] !== false && Number.isFinite(e.t) && Number.isFinite(e.m) && (e.t < settings.duration || e.land)).sort((a, b) => a.t - b.t);
    // an open hat is closed by the next hat
    const hats = song.events.filter((e) => e.role === 'h' || e.role === 'o');
    hats.forEach((e, i) => { if (e.role === 'o' && hats[i + 1]) e.d = Math.max(0.06, hats[i + 1].t - e.t); });
    song.line = tune.map((n) => ({ b: n.s / 4, d: n.d / 4, m: n.m }));
    // how strong every bar is on the scale from 0 to 10: by itself, and with the curve
    const power = (L) => clamp((L - 0.6) / STEP, 0, 10);
    song.power = secOf.map((s, b) => ({ t: b ? tm(b * 16) : 0, own: s.tag === 'Z' ? 0 : power(level0(b)), now: s.tag === 'Z' ? 0 : power(level(b)), fixed: fixed(s) }));
    /** The tune and the chords of this song, for playing it in another style. */
    song.theme = () => {
      if (th && !rs.melody && !rs.chords) return settings.scale ? MG.THEME.recast(th.src, mode) : th.src; // it was borrowed, so it is passed on as it came
      const stand = (type, tag) => ({ type, tag, flat: true, bars: 99, index: 1e6, run: 0, sung: 0, from: 0, sub: 0, shift: 0 }), sheet = {}, hook = {};
      for (const id of ['A', 'B', 'C']) {
        const x = said[id], s = x ? Object.assign({}, x.s, { shift: 0 }) : stand(id, { A: 'V', B: 'C', C: 'B' }[id]), at = x ? (tunes[id] ? s.from : s.sung || 0) : 0, k0 = (j) => (j < at ? j - at + Math.ceil(at / 8) * 8 : j - at);
        sheet[id] = [...Array(8).keys()].map((j) => { const a = chordIn(s, k0(j), 0); return a.split ? [a.sym, chordIn(s, k0(j), 8).sym] : [a.sym]; });
        if (!x) continue;
        const own = ((sections.find((q) => q.type === id) || x.s).shift || 0) * (tunes[id] ? 0 : 1);
        const l = x.hk.filter((n) => n.k < 8).map((n) => { const c = chordIn(s, k0(n.k), n.st); return { k: n.k, st: n.st, d: n.d + (n.end ? 2 : 0), m: tunes[id] && lent ? n.m : bent(n.m - own, n.strong ? c.pcs : penta(c)) }; });
        hook[id] = l.map((n, i) => Object.assign(n, { d: Math.min(n.d, l[i + 1] ? (l[i + 1].k - n.k) * 16 + l[i + 1].st - n.st : 14) }));
      }
      return MG.THEME.from({ style: th ? th.src.style : settings.style, flavor: th ? th.src.flavor : st.flavorIndex, meter: 4, mode, key: keyPc, bpm, sheet, hook });
    };
    return song;
  };

  /* How loud every instrument comes out (dB), as the tune and as the chords. Fitted on 245 recorded passages of 123 styles: from the notes alone the loudness
     of any passage can be told to within about 1.2 dB, so that a song can be balanced before a note of it is recorded. */
  const LOUD = {
    melody: { c_bsn: -22.7, c_clar: -21.1, c_flute: -20.3, c_harm: -23.2, c_horn: -20.4, c_marimba: -23.5, c_piano: -21.9, c_sax: -20.1, c_solo: -23.1, c_tpt: -20.7, c_vc: -20, c_vibes: -24, c_vln: -23, c_xylo: -25.7, chip: -24.1, cow: -22.7, dlead: -21.4, g_acc: -21.8, g_dg: -22.2, g_eg: -22.4, g_glock: -27.2, g_hang: -22.3, g_jg: -22.4, g_kal: -23.4, g_nyl: -24, g_oca: -20.7, g_steel: -21.7, org: -21.4, pluck: -23, rave: -21.7, sigp: -23.5, slead: -19.8, ssaw: -22.2, vox: -22.2 },
    chords: { c_horn: -25.9, c_low: -28.1, c_marimba: -29.3, c_piano: -28.5, c_pizz: -28.9, c_stac: -24.6, c_vc: -28.7, c_vibes: -29.9, c_vla: -30.5, c_vln: -30.1, chip: -29.3, choir: -28.7, fme: -27.8, g_acc: -28.4, g_ag: -28.4, g_dg: -27.6, g_eg: -27.3, g_glock: -29.6, g_hang: -27.4, g_jg: -29.3, g_kal: -28.8, g_nyl: -31, g_rho: -27.4, g_uke: -29.4, org: -23.5, pad: -30, rave: -29.3, seq: -28.5, splk: -29.6, ssaw: -27.2 },
  };
  const HELD = new Set([...SUS, ...Object.values(WHO).filter((w) => w[3]).map((w) => w[0])]), db = (x) => Math.pow(10, x / 20), dB = (p) => 10 * Math.log10(p + 1e-12);
  /** What one note adds to the loudness of its bar. */
  function adds(e) {
    const c = Math.pow(10, (LOUD[e.part][e.inst] == null ? (e.part === 'melody' ? -22.3 : -28.4) : LOUD[e.part][e.inst]) / 10) * (e.far ? 0.4 : 1);
    return c * (HELD.has(e.inst) ? Math.pow(e.v * (e.x ? Math.max(...e.x.map((q) => q[1])) : 1), 2.9) * 0.8 * e.d : Math.pow(e.v, 2.5) * 0.9 * (1 - Math.exp((-2 * (e.d + Math.min(e.ring || 0, 1.2) * 0.5)) / 1.8)));
  }
  /** Balances a song like somebody at a mixing desk: the tune in front of the chords, though not far away from them, and a chorus that is fuller than the verse.
      Gives the change (dB) of tune and chords for each kind of section. riff: the guitars are the song, so they may stand next to the tune. */
  function balance(ev, secOf, riff) {
    const sum = {}, set = {}, half = (x) => Math.round(x * 2) / 2;
    for (const s of secOf) if (s.tag !== 'Z' && s.way !== 'hit') { const x = (sum[s.type] = sum[s.type] || { m: 0, c: 0, sung: new Set(), bars: 0 }); x.bars++; }
    for (const e of ev) {
      if (e.dead || (e.part !== 'melody' && e.part !== 'chords')) continue; const b = Math.floor((e.s + 0.01) / 16), s = secOf[b], x = s && s.tag !== 'Z' && s.way !== 'hit' && sum[s.type]; if (!x) continue;
      if (e.part === 'melody') { x.m += adds(e); if (!e.far) x.sung.add(b); } else x.c += adds(e);
    }
    const both = ['A', 'B'].filter((t) => sum[t] && sum[t].m > 0 && sum[t].c > 0 && sum[t].sung.size > 1);
    for (const t of both) {
      const x = sum[t], ahead = dB(x.m / x.sung.size) - dB(x.c / x.bars), low = riff ? -0.5 : t === 'A' ? 2.6 : 2.4, high = 6.5, less = Math.max(0, low - ahead), more = Math.max(0, ahead - high);
      set[t] = { melody: Math.min(2, less * 0.4) - Math.min(2, more * 0.5), chords: -Math.min(4, less * 0.6) + Math.min(2, more * 0.5) };
    }
    if (both.length === 2) { // a chorus has to lift
      const level = (t) => dB((sum[t].m * Math.pow(10, set[t].melody / 10)) / sum[t].sung.size + (sum[t].c * Math.pow(10, set[t].chords / 10)) / sum[t].bars), d = clamp(2.4 - (level('B') - level('A')), 0, 3.4) / 2;
      for (const p of ['melody', 'chords']) { set.B[p] += d; set.A[p] -= d; }
    }
    set.all = { melody: 0, chords: 0 }; for (const p of ['melody', 'chords']) { for (const t of both) set.all[p] += set[t][p] / both.length; for (const k in set) set[k][p] = half(set[k][p]); }
    return set;
  }
  // Instruments with one or two recordings per note: a soft note was the loud one turned down, which no player can do. [how much duller a softer stroke gets]
  const TOUCHY = { g_eg: 1, g_jg: 1, g_nyl: 1, g_ag: 1, g_uke: 0.8, g_dg: 0.4, g_kal: 0.8, g_hang: 0.8, g_steel: 0.7, g_glock: 0.6, c_vibes: 0.8, c_marimba: 0.9, c_xylo: 0.7, c_pizz: 0.8, g_ebass: 0.8, g_up: 0.8 };
  /** How the notes are touched: softer strokes are rounder, and accompaniments swell and relax over every four bars. */
  function touch(ev, secOf, kept, airy) {
    if (airy) for (const e of ev) if (e.part === 'chords' && !e.dead && !e.held && !HELD.has(e.inst)) { const p = e.s / 16, s = secOf[Math.min(secOf.length - 1, Math.floor(p + 0.001))]; e.v = clamp(e.v * (0.94 + 0.11 * Math.sin((Math.PI * (((p - s.start) % 4) + 4) % 4) / 4)), 0.04, 1); }
    const sum = {}; for (const e of ev) if (TOUCHY[e.inst] && !e.dead) { const x = (sum[e.part + e.inst] = sum[e.part + e.inst] || [0, 0]); x[0] += e.v; x[1]++; }
    const mean = kept('touch', Object.fromEntries(Object.entries(sum).map(([k, x]) => [k, x[0] / x[1]])));
    for (const e of ev) { const k = TOUCHY[e.inst]; if (!k || e.dead) continue; const y = Math.sin(e.s * 12.9898 + e.m * 78.233) * 43758.5453, own = ((y - Math.floor(y)) * 2 - 1) * 0.8, x = clamp((e.v - (mean[e.part + e.inst] || e.v)) * 17, -6, 2.5) * k + own * k; if (Math.abs(x) > 0.35) e.sh = Math.round(x * 10) / 10; }
  }

  /** Goes over the finished song: at most a few drums at once, chords out of the way of the tune, one bass note at a time. */
  function arrange(ev, tune, tm) {
    const mel = tune.map((n) => ({ a: tm(n.s), z: tm(n.s + n.d), m: n.m })).sort((a, b) => a.a - b.a);
    let from = 0;
    for (const e of ev.filter((x) => x.part === 'chords' && !x.dead).sort((a, b) => a.t - b.t)) {
      while (from < mel.length && mel[from].z < e.t - 8) from++;
      let near = 0, rub = 0, on = 0; const d = Math.max(0.12, e.d);
      for (let i = from; i < mel.length && mel[i].a < e.t + d; i++) { const n = mel[i], o = Math.min(n.z, e.t + d) - Math.max(n.a, e.t); if (o <= 0.02) continue; on += o; const q = mod12(e.m - n.m); if (q === 1 || q === 11) rub += o; if (e.m >= n.m - 1 && e.m <= n.m + 5) near += o; }
      if (rub > d * 0.3) { if (d < 0.6 || rub > d * 0.6) e.dead = true; else e.v *= 0.6; }
      else if (near > d * 0.4) e.v *= 0.72;
      e.v *= 1 - 0.1 * Math.min(1, on / d);
    }
    const group = [];
    for (const e of ev.filter((x) => x.part === 'drums' && !x.dead).sort((a, b) => a.t - b.t)) { const g = group[group.length - 1]; if (g && e.t - g[0].t < 0.04) g.push(e); else group.push([e]); }
    const RANK = { k: 9, s: 8, sd: 8, bd: 8, tk: 8, c: 7, x: 7, r: 6, cj: 8, cs: 7 };
    for (const g of group) { const seen = new Set(); g.sort((a, b) => (RANK[b.role] || 3) + b.v - (RANK[a.role] || 3) - a.v).forEach((e, i) => { if (seen.has(e.inst) || seen.size >= 5) e.dead = true; seen.add(e.inst); }); }
    const bass = ev.filter((x) => x.part === 'bass' && !x.dead).sort((a, b) => a.t - b.t);
    bass.forEach((e, i) => { const n = bass[i + 1]; if (n && e.t + e.d > n.t - 0.004) e.d = Math.max(0.04, n.t - e.t - 0.004); });
  }

  MG.BAND.WHO = WHO;
  // How open the top of the finished song is: [where it starts (Hz), how much (dB)]. See TONE in cine-render.js for how it was measured.
  const TONE = {
    4: { rush: [1600, 1.5], dance: [1600, 1.5], groove: [1600, 2.5], pop: [1600, 2], bed: [1600, 2.5], soft: [1600, 4.5], tease: [1800, 2] },
    3: { rush: [2600, 4.5], epic: [2600, 4.5], score: [2600, 5], soft: [2400, 6], dread: [3000, 4], tease: [3000, 4] },
  };
  /** Every track goes to the engine its style was written for. Tracks from earlier versions keep the sound they were saved with. */
  MG.compose = (s) => {
    const engine = MG.engineFor(s.style, s.flavor), write = (x) => (engine === 4 ? MG.composeBand(x) : MG.composeCine(Object.assign({}, x, { engine: 3 })));
    let song;
    if (MG.FORM.readCurve(s.curve)) { const marks = new MG.Marks(); write(Object.assign({}, s, { curve: null, marks })); marks.again = true; song = write(Object.assign({}, s, { marks })); song.settings = s; } else song = write(s);
    if (!(s.engine < 5)) { const k = TONE[engine][engine === 4 ? song.style.band.kind : MG.CINE.conceptOf(song.style).kind], own = (s.engine < 7 ? MG.TONES : s.engine < 8 ? MG.WEIGHTS : MG.BOOMS)[s.style + ':' + s.flavor]; if (engine === 3 && !(s.engine < 7)) { song.heavy = true; song.clear = !(s.engine < 8); for (const e of song.events) { const to = song.clear ? MACHINE[e.inst] : e.inst === 'skick' && ['kun', 1]; if (to) { e.inst = to[0]; e.v *= to[1]; if (TUNED.has(to[0])) e.m = deepOf(song.keyPc || 0); } } } song.tone = k ? (own ? k.concat([own]) : k) : null; } // (tone.js)
    return song;
  };
  MG.OFFSET = OFFSET;
})();
