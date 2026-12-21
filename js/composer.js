/* Composer: turns settings + seed into a list of timed note/drum events. */
(function () {
  'use strict';
  const MG = window.MG;
  const { RNG, T } = MG;

  const OFFSET = 0.03; // tiny lead-in so the first transient isn't clipped
  const SEC_FACTOR = { intro: 0.5, A: 0.72, B: 1.0, C: 0.45, outro: 0.55 };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /** Pattern string -> hits. x = accent, o = normal, g = ghost. */
  const patCache = new Map();
  function pat(str) {
    if (patCache.has(str)) return patCache.get(str);
    const out = [];
    for (let i = 0; i < str.length; i++) {
      const c = str[i];
      if (c === 'x') out.push({ s: i, v: 1 });
      else if (c === 'o') out.push({ s: i, v: 0.75 });
      else if (c === 'g') out.push({ s: i, v: 0.42 });
    }
    patCache.set(str, out);
    return out;
  }

  const INST_RANGE = {
    piano: [62, 86], ep: [60, 82], bell: [72, 93], marimba: [64, 86], whistle: [72, 88],
    flute: [67, 88], horn: [57, 77], strlead: [62, 84], lead: [64, 84], pluck: [64, 86],
  };

  const MEL_T = {
    pop: [1, .15, .55, .3, .75, .15, .6, .35, .9, .15, .55, .3, .7, .15, .55, .25],
    travel: [1, .1, .45, .45, .6, .1, .65, .3, .85, .1, .45, .45, .6, .1, .5, .2],
    chill: [1, 0, .45, .1, .5, 0, .5, .1, .7, 0, .4, .1, .45, 0, .3, 0],
    cine: [1, 0, 0, 0, .35, 0, .15, 0, .7, 0, 0, 0, .35, 0, .15, 0],
    epic: [1, 0, .15, 0, .3, 0, .55, 0, .85, 0, .2, 0, .5, 0, .35, 0],
    hiphop: [1, 0, .35, .4, .3, 0, .6, .2, .7, 0, .3, .45, .3, .2, .4, 0],
    suspense: [1, 0, 0, 0, 0, 0, .3, 0, .45, 0, 0, 0, .2, 0, .25, 0],
    corp: [1, 0, .6, 0, .8, 0, .6, 0, .9, 0, .6, 0, .75, 0, .5, 0],
  };

  // ------------------------------------------------------------------ structure
  function buildStructure(bars) {
    if (bars <= 4) return [{ type: 'B', bars }];
    if (bars < 8) return [{ type: 'intro', bars: bars - 4 }, { type: 'B', bars: 4 }];
    const n4 = Math.floor(bars / 4), r = bars % 4;
    let units;
    if (n4 === 2) units = ['A', 'B'];
    else if (n4 === 3) units = ['intro', 'A', 'B'];
    else if (n4 === 4) units = ['intro', 'A', 'B', 'B'];
    else if (n4 === 5) units = ['intro', 'A', 'A', 'B', 'B'];
    else {
      const cyc = ['A', 'A', 'B', 'B', 'C', 'B', 'B'];
      const body = [];
      for (let i = 0; i < n4 - 2; i++) body.push(cyc[i % cyc.length]);
      body[body.length - 1] = 'B';
      units = ['intro', ...body, 'outro'];
    }
    const secs = [];
    for (const u of units) {
      const prev = secs[secs.length - 1];
      if (prev && prev.type === u && u !== 'intro' && u !== 'outro' && prev.bars < 8) prev.bars += 4;
      else secs.push({ type: u, bars: 4 });
    }
    if (r > 0) {
      if (secs[0].type === 'intro') secs[0].bars += r;
      else secs.unshift({ type: 'intro', bars: r });
    }
    return secs;
  }

  // ------------------------------------------------------------------ main
  function compose(settings) {
    const st = MG.STYLES[settings.style];
    const seed = settings.seed;
    const R = (l) => new RNG(seed, settings.style + '/' + l);
    const rM = R('main'), rI = R('inst');

    const variant = rM.pick(st.variants);
    const keyPc = rM.pick(st.keys);
    const scalePcs = T.MODES[variant.mode].map((i) => T.mod12(keyPc + i));

    // ---- fit bars to requested length (exact duration, natural ending)
    let bpm = settings.bpm;
    let barSec = 240 / bpm;
    const usable = settings.duration - OFFSET;
    const bars = Math.max(1, Math.round((usable - st.tail) / barSec));
    let tail = usable - bars * barSec;
    if (tail < 1.6 || tail > st.tail + 1.4) {
      tail = Math.min(st.tail, Math.max(1.6, usable * 0.25));
      barSec = (usable - tail) / bars;
      bpm = 240 / barSec;
    }
    const beatSec = barSec / 4, stepSec = beatSec / 4;
    const swing = st.swing;

    // ---- sections + progressions
    const secList = buildStructure(bars);
    const progs = {};
    progs.A = rM.pick(variant.progs.A);
    progs.B = rM.chance(0.25) ? progs.A : rM.pick(variant.progs.B);
    progs.C = variant.progs.C ? rM.pick(variant.progs.C) : progs.A;
    progs.intro = rM.chance(0.5) ? progs.A : progs.B;
    progs.outro = rM.chance(0.5) ? progs.A : progs.B;

    const e = settings.energy / 10;
    const occ = {};
    let start = 0;
    const sections = secList.map((s, i) => {
      occ[s.type] = (occ[s.type] || 0) + 1;
      const sec = {
        type: s.type, bars: s.bars, start, index: i, occ: occ[s.type] - 1,
        prog: progs[s.type],
        I: clamp(0.12 + e * 0.88 * SEC_FACTOR[s.type] + (s.type === 'B' && occ[s.type] > 1 ? 0.05 : 0), 0, 1),
      };
      start += s.bars;
      return sec;
    });

    const barInfo = [];
    sections.forEach((sec, si) => {
      const L = sec.prog.length;
      for (let k = 0; k < sec.bars; k++) {
        // intros count back from the end so they always lead into the next section
        const idx = sec.type === 'intro' ? (((k - sec.bars) % L) + L) % L : k % L;
        const sym = sec.prog[idx];
        const chord = T.parseChord(sym);
        const pcs = chord.tones.map((t) => T.mod12(keyPc + chord.root + t));
        barInfo.push({
          b: sec.start + k, sec, bis: k, type: sec.type, I: sec.I, sym, chord, pcs,
          rootPc: T.mod12(keyPc + chord.root),
          last: k === sec.bars - 1, next: sections[si + 1] || null, prevSec: sections[si - 1] || null,
        });
      }
    });

    const inst = {
      drums: st.drums === 'hiphop' ? rI.pick(['trap', 'trap', 'boombap']) : st.drums,
      bass: rI.pick(st.bass),
      chords: rI.pick(st.chords),
      pad: st.pad ? rI.pick(st.pad) : null,
      melody: rI.pick(st.melody),
      arp: st.arp,
    };

    const rN = R('name');
    const words = MG.NAME_WORDS[settings.style];
    const name = rN.pick(words[0]) + ' ' + rN.pick(words[1]);

    const song = {
      settings, style: st, styleKey: settings.style, seed, name,
      bpm, barSec, beatSec, stepSec, swing, bars, tail,
      duration: settings.duration, endT: OFFSET + bars * barSec,
      keyPc, minor: variant.minor, mode: variant.mode, scalePcs, variant,
      sections, barInfo, inst, events: [], kickSteps: [],
    };
    song.t = (bar, step) => {
      const i = Math.floor(step), frac = step - i;
      let off = i * stepSec + frac * stepSec;
      if (i % 2 === 1) off += stepSec * (swing - 0.5) * 2;
      return OFFSET + bar * barSec + off;
    };
    song.keyName = T.NOTE_NAMES[keyPc] + (variant.minor ? ' minor' : ' major');

    // Every part has its own random stream, so turning one instrument off
    // never changes what the others play.
    genDrums(song, R('drums'));
    genBass(song, R('bass'));
    genChords(song, R('chords'));
    genMelody(song, R('melody'));
    genExtras(song, R('extras'));
    genEnding(song, R('ending'));

    const parts = settings.parts;
    song.events = song.events.filter((ev) => parts[ev.part]);
    song.events.sort((a, b) => a.t - b.t);
    song.kickTimes = parts.drums
      ? song.events.filter((ev) => ev.inst === 'kick').map((ev) => ev.t)
      : [];
    return song;
  }

  // ------------------------------------------------------------------ drums
  function defaultLevel(B) {
    const I = B.I;
    switch (B.type) {
      case 'intro': return I > 0.45 ? 1 : 0;
      case 'A': return I < 0.2 ? 1 : 2;
      case 'B': return I < 0.25 ? 1 : I < 0.5 ? 2 : 3;
      case 'C': return I > 0.45 ? 1 : 0;
      case 'outro': return I > 0.35 ? 1 : 0;
    }
    return 0;
  }

  const KITS = {
    pop: {
      setup: (r) => ({
        kA: r.pick(['x.....o.x.......', 'x.....o.x.o.....', 'x.......x.o.....', 'x..o....x.......']),
        four: r.chance(0.45),
      }),
      bar(c, s) {
        const { lvl, B, fill } = c;
        const cut = fill ? (B.I > 0.7 ? 8 : 12) : 16;
        if (lvl === 1) {
          c.line('kick', 'x.......x.......', 0.75, 0, cut);
          c.line('hat', 'x.o.x.o.x.o.x.o.', 0.6);
        } else {
          c.line('kick', s.four ? 'x...x...x...x...' : B.bis % 4 === 3 ? 'x.....o.x..o..o.' : s.kA, 1, 0, cut);
          c.line('clap', '....x.......x...', 1, 0, cut);
          if (lvl === 3 && B.I > 0.75) c.line('snare', '....x.......x...', 0.55, 0, cut);
          c.line('hat', lvl === 3 && B.I > 0.62 ? 'xgogxgogxgogxgog' : 'x.o.x.o.x.o.x.o.', 1);
          if (lvl === 3 && s.four) c.line('ohat', '..o...o...o...o.', 0.8, 0, cut);
          if (lvl === 3 && B.I > 0.8) c.line('tamb', '....o.......o...', 0.8);
        }
        if (fill) c.roll('snare', cut, 16, 1, 0.35, 1);
      },
    },
    corporate: {
      setup: (r) => ({ kA: r.pick(['x.......x.......', 'x.......x.o.....', 'x.....o.x.......']) }),
      bar(c, s) {
        const { lvl, B, fill } = c;
        const cut = fill ? (B.I > 0.7 ? 8 : 12) : 16;
        if (lvl === 1) {
          c.line('kick', 'x.......x.......', 0.7, 0, cut);
          c.line('shaker', 'gogogogogogogogo', 0.7);
        } else {
          c.line('kick', s.kA, 1, 0, cut);
          c.line('clap', '....x.......x...', 0.95, 0, cut);
          c.line('hat', 'x.o.x.o.x.o.x.o.', 0.85);
          if (lvl === 3) c.line('shaker', 'gogogogogogogogo', 0.8);
          if (lvl === 3 && B.bis % 2 === 1) c.line('ohat', '..............o.', 0.8, 0, cut);
        }
        if (fill) c.roll('snare', cut, 16, 1, 0.3, 0.9);
      },
    },
    tropical: {
      setup: (r) => ({ perc: r.pick(['x..x..x...x..x..', 'x..x..x.x..x..x.', '..x..x....x..x..']) }),
      bar(c, s) {
        const { lvl, B, fill } = c;
        const cut = fill ? 12 : 16;
        if (lvl === 1) {
          c.line('kick', 'x...x...x...x...', 0.6, 0, cut);
          c.line('shaker', 'gogogogogogogogo', 0.6);
        } else {
          c.line('kick', 'x...x...x...x...', 0.85, 0, cut);
          c.line('snap', '....x.......x...', 1, 0, cut);
          c.line('shaker', 'gogogogogogogogo', 0.85);
          c.line(lvl === 3 ? 'ohat' : 'hat', '..o...o...o...o.', lvl === 3 ? 0.7 : 0.9);
          if (lvl === 3) c.line('block', s.perc, 0.8, 0, cut);
          if (lvl === 3 && B.I > 0.8) c.line('clap', '....x.......x...', 0.5, 0, cut);
        }
        if (fill) c.roll('snare', 12, 16, 1, 0.3, 0.8);
      },
    },
    boombap: {
      setup: (r) => ({
        kA: r.pick(['x.........x.....', 'x......x..x.....', 'x.....o...o.....', 'x.........o..o..']),
        kB: r.pick(['x.........x.....', 'x......x..x..o..', 'x.....o...o...g.', 'x.x.......x.....']),
        ghost: r.chance(0.6),
        rimVerse: r.chance(0.35),
      }),
      bar(c, s) {
        const { lvl, B, fill, r } = c;
        const cut = fill ? 13 : 16;
        if (lvl === 1) {
          c.line('hat', 'o.g.o.g.o.g.o.g.', 0.55, 0, 16, 0.1);
          c.line('kick', 'x.........x.....', 0.6, 0, cut);
          return;
        }
        c.line('kick', B.bis % 2 === 1 ? s.kB : s.kA, 1, 0, cut);
        c.line(s.rimVerse && B.type === 'A' ? 'rim' : 'snare', '....x.......x...', 1, 0, 16);
        if (s.ghost && B.I > 0.4) {
          if (r.chance(0.5)) c.hit('snare', 7, 0.3);
          if (r.chance(0.4)) c.hit('snare', 15, 0.28);
        }
        c.line('hat', 'x.o.x.o.x.o.x.o.', 0.8, 0, 16, 0.06);
        if (lvl === 3) {
          for (const st of [1, 3, 5, 9, 11, 13]) if (r.chance(0.22)) c.hit('hat', st, 0.3);
          if (r.chance(0.3)) c.hit('ohat', 14, 0.5);
        }
      },
    },
    trap: {
      setup: (r) => ({
        kA: r.pick(['x......x..x.....', 'x..x......x.....', 'x.....x..x......', 'x.......x..x....']),
        kB: r.pick(['x......x..x...x.', 'x..x......x..x..', 'x.....x..x....x.']),
        hat8: r.chance(0.3),
      }),
      bar(c, s) {
        const { lvl, B, fill, r } = c;
        if (lvl === 1) {
          c.line('hat', 'x.o.x.o.x.o.x.o.', 0.6);
          c.line('kick', 'x...............', 0.7);
          return;
        }
        c.line('kick', B.bis % 2 === 1 ? s.kB : s.kA, 1, 0, fill ? 8 : 16);
        c.line('clap', '....x.......x...', 1);
        let rollBeat = -1;
        if (fill) rollBeat = 3;
        else if (r.chance(0.45)) rollBeat = r.chance(0.6) ? 3 : r.pick([1, 2]);
        const hats = s.hat8 && B.I < 0.6 ? 'x.o.x.o.x.o.x.o.' : 'xgogxgogxgogxgog';
        for (const n of pat(hats)) if (Math.floor(n.s / 4) !== rollBeat) c.hit('hat', n.s, n.v);
        if (rollBeat >= 0) {
          const div = r.pick([2, 1.5, 2]);
          c.roll('hat', rollBeat * 4, rollBeat * 4 + 4, div, 0.4, 0.85);
        }
        if (lvl === 3 && r.chance(0.35)) c.hit('ohat', r.pick([6, 14]), 0.6);
      },
    },
    epic: {
      setup: (r) => ({ tA: r.pick(['x.....o.x.....o.', 'x..o..x.x..o..x.', 'x.....x...x.....', 'x.....o.x..o.o..']) }),
      bar(c, s) {
        const { lvl, B, fill } = c;
        const cut = fill ? 8 : 16;
        if (lvl === 1) {
          c.line('taiko', 'x.......x.......', 0.65, 0, cut);
          c.line('kick', 'x.......x.......', 0.6, 0, cut);
        } else {
          c.line('taiko', s.tA, 1, 0, cut);
          c.line('kick', lvl === 3 ? 'x.....o.x.......' : 'x.......x.......', 0.85, 0, cut);
          if (lvl === 3) {
            c.line('snare', '....x.......x...', 1, 0, cut);
            c.line('hat', 'xgogxgogxgogxgog', 0.7);
            if (B.bis % 2 === 1 && !fill) { c.hit('tomHi', 14, 0.7); c.hit('tomLo', 15, 0.8); }
          } else if (B.I > 0.4) c.line('shaker', 'x.o.x.o.x.o.x.o.', 0.7);
        }
        if (fill) {
          if (B.I > 0.55) for (let k = 8; k < 16; k++) c.hit(k % 2 ? 'tomLo' : 'tomHi', k, 0.4 + 0.6 * (k - 8) / 8);
          else c.roll('taiko', 8, 16, 0.5, 0.5, 1);
        }
      },
    },
    cine: {
      setup: () => ({}),
      level(B) {
        const I = B.I;
        if (B.type === 'A') return I > 0.45 ? 1 : 0;
        if (B.type === 'B') return I < 0.3 ? 1 : I < 0.65 ? 2 : 3;
        return 0;
      },
      bar(c) {
        const { lvl, B, fill } = c;
        if (lvl === 1) c.line('kick', 'x.......x.......', 0.55);
        else {
          c.line('kick', 'x.........x.....', 0.85, 0, fill ? 8 : 16);
          c.line('snare', '........x.......', 0.9);
          if (lvl === 3) { c.line('hat', 'x.o.x.o.x.o.x.o.', 0.5); c.hit('taiko', 0, 0.5); }
        }
        if (fill && B.I > 0.55) c.roll('snare', 10, 16, 1, 0.2, 0.9);
      },
    },
    suspense: {
      setup: () => ({}),
      level(B) {
        if (B.type === 'intro' || B.type === 'C' || B.type === 'outro') return 1;
        if (B.type === 'A') return B.I < 0.2 ? 1 : 2;
        return B.I < 0.25 ? 2 : 3;
      },
      bar(c) {
        const { lvl, B, fill } = c;
        c.line('kick', 'x..o............', 0.75);
        if (lvl >= 2) c.line('rim', lvl === 3 ? 'ogggogggogggoggg' : 'o.g.o.g.o.g.o.g.', 0.7);
        if (lvl === 3) {
          c.line('taiko', 'x.....x...x.....', 0.8, 0, fill ? 8 : 16);
          if (B.I > 0.6) c.line('snare', '............x...', 0.8, 0, fill ? 8 : 16);
        }
        if (fill) c.roll('tomLo', 8, 16, 1, 0.3, 1);
      },
    },
  };

  function genDrums(song, r) {
    const kit = KITS[song.inst.drums];
    const state = kit.setup(r);
    const ev = song.events;
    for (const B of song.barInfo) {
      const kicks = [];
      song.kickSteps[B.b] = kicks;
      const lvl = kit.level ? kit.level(B) : defaultLevel(B);
      if (lvl === 0) continue;
      const hit = (inst, step, v) => {
        ev.push({
          part: 'drums', inst,
          t: song.t(B.b, step) + (inst === 'kick' ? 0 : r.gauss() * 0.0025),
          v: clamp(v * (0.9 + 0.2 * r.float()), 0.05, 1),
        });
        if (inst === 'kick') kicks.push(step);
      };
      const c = {
        B, lvl, r, hit,
        fill: B.last && B.next && B.next.type === 'B' && B.type !== 'B' && lvl >= 1 && B.sec.bars >= 2,
        line(inst, p, vel = 1, lo = 0, hi = 16, drop = 0) {
          for (const n of pat(p)) if (n.s >= lo && n.s < hi && !(drop && r.chance(drop))) hit(inst, n.s, n.v * vel);
        },
        roll(inst, from, to, perStep, v0, v1) {
          const n = Math.round((to - from) * perStep);
          for (let k = 0; k < n; k++) hit(inst, from + k / perStep, v0 + (v1 - v0) * (k / Math.max(1, n - 1)));
        },
      };
      kit.bar(c, state);
      const newSec = B.bis === 0 && B.prevSec && B.prevSec.type !== B.type;
      if (newSec && lvl >= 2 && (B.type === 'B' || B.type === 'A') && song.inst.drums !== 'boombap' && song.inst.drums !== 'trap') {
        hit('crash', 0, 0.9);
        if (!kicks.includes(0)) hit('kick', 0, 1);
      }
    }
  }

  // ------------------------------------------------------------------ bass
  function genBass(song, r) {
    const st = song.style, inst = song.inst.bass, mode = st.bassStyle;
    const lo = st.bassLow;
    const bn = (pc) => lo + T.mod12(pc - lo);
    const lofiPat = r.pick(['x.........x.....', 'x.......x.....x.', 'x.....x...x.....', 'x.........x...x.']);
    const tropPat = r.pick(['x..x..x...x..x..', 'x..x..x.x.......', 'x.....x.x..x..x.']);
    let last = null, prevPitch = null;

    for (const B of song.barInfo) {
      const type = B.type, I = B.I;
      let on = type === 'A' || type === 'B' || type === 'outro' || (type === 'intro' && I > 0.45);
      let sustain = type === 'C' || (type === 'intro' && on);
      if (mode === 'sub') { on = type !== 'intro' || I > 0.3; sustain = true; }
      if (mode === 'pulse') { on = true; sustain = false; }
      if (!on) { last = null; continue; }

      const root = bn(B.rootPc);
      const nextB = song.barInfo[B.b + 1];
      const nextRoot = nextB ? bn(nextB.rootPc) : root;
      const fifth = root + 7 <= lo + 18 ? root + 7 : root - 5;
      const out = (step, steps, m, v, extra) => {
        const e = Object.assign({ part: 'bass', inst, t: song.t(B.b, step), d: steps * song.stepSec, m, v: clamp(v, 0.1, 1) }, extra || {});
        song.events.push(e);
        last = e;
        prevPitch = m;
        return e;
      };
      const approach = () => {
        const cands = [nextRoot - 2, nextRoot - 1, nextRoot + 1, nextRoot + 2].filter((m) => song.scalePcs.includes(T.mod12(m)));
        return cands.length ? r.pick(cands) : nextRoot - 1;
      };
      const play = (p, opts = {}) => {
        const hits = pat(p);
        hits.forEach((n, i) => {
          const nextS = i + 1 < hits.length ? hits[i + 1].s : 16;
          let m = root;
          if (opts.oct && n.v < 1 && r.chance(opts.oct)) m = root + 12;
          if (opts.fifth && i > 0 && r.chance(opts.fifth)) m = fifth;
          if (i === hits.length - 1 && i > 0 && nextRoot !== root && r.chance(opts.approach || 0)) m = approach();
          out(n.s, Math.max(1, (nextS - n.s) * (opts.legato || 0.85)), m, 0.85 * n.v + 0.15 + r.float() * 0.05);
        });
      };

      if (sustain) {
        if (last && last.m === root && B.bis > 0 && mode !== 'pulse') last.d += song.barSec;
        else out(0, 16, root, mode === 'sub' ? 0.85 : 0.7);
        continue;
      }

      switch (mode) {
        case 'pop':
          if (I < 0.35) play('x.......x.......', { approach: 0.4 });
          else if (I < 0.7) play('x..x..x.x..x..x.', { approach: 0.45, fifth: 0.15 });
          else play('x.o.x.o.x.o.x.o.', { oct: 0.5, approach: 0.45, legato: 0.75 });
          break;
        case 'tropical':
          play(I < 0.35 ? 'x.......x.......' : tropPat, { fifth: 0.25, approach: 0.35, legato: 0.8 });
          break;
        case 'corp':
          play(I < 0.5 ? 'x...x...x...x...' : 'x.x.x.x.x.x.x.x.', { approach: 0.3, legato: 0.8 });
          break;
        case 'epic':
          if (type === 'B' && I > 0.6) play('x.o.x.o.x.o.x.o.', { oct: 0.9, legato: 0.8 });
          else if (type === 'B') play('x.......x.......', {});
          else {
            if (last && last.m === root && B.bis > 0) last.d += song.barSec;
            else out(0, 16, root, 0.8);
          }
          break;
        case 'lofi':
          play(lofiPat, { fifth: 0.3, approach: 0.4, legato: 0.92 });
          break;
        case '808': {
          const ks = song.kickSteps[B.b] && song.kickSteps[B.b].length ? song.kickSteps[B.b].slice().sort((a, b) => a - b) : [0];
          ks.forEach((s, i) => {
            const nextS = i + 1 < ks.length ? ks[i + 1] : 16;
            let m = root;
            if (i > 0 && r.chance(0.2)) m = r.chance(0.5) ? root + 12 : fifth;
            const glide = prevPitch !== null && prevPitch !== m && r.chance(0.5) ? prevPitch : null;
            out(s, Math.max(1, nextS - s - 0.2), m, i === 0 ? 1 : 0.85, glide !== null ? { glideFrom: glide } : null);
          });
          break;
        }
        case 'pulse': {
          const p = type === 'intro' || type === 'C' ? 'x.......x.......' : I > 0.6 ? 'xgogxgogxgogxgog' : 'x.o.x.o.x.o.x.o.';
          pat(p).forEach((n) => {
            const m = n.s === 14 && r.chance(0.25) ? root + 1 : root;
            out(n.s, p[1] === '.' && p[2] === '.' ? 7 : 1.2, m, 0.55 + 0.45 * n.v);
          });
          break;
        }
        default:
          out(0, 16, root, 0.8);
      }
    }
  }

  // ------------------------------------------------------------------ chords
  const CENTER = { piano: 63, ep: 61, pluck: 67, strings: 60, darkpad: 52, pad: 62 };

  function genChords(song, r) {
    const st = song.style, inst = song.inst.chords, key = song.styleKey;
    const ev = song.events;
    let prev = null;
    const pianoPats = r.pick([
      ['x.......x.......', 'x.....x.x.......', 'x..x..x...x.....'],
      ['x.......x.......', 'x...x...x...x...', 'x.....x...x.x...'],
    ]);
    const epPat = r.pick(['x.........x.....', 'x.......x.......', 'x.....x...x.....', 'x...............']);
    const strumLow = [[0, 'D'], [8, 'D']];
    const strumMid = [[0, 'D'], [6, 'D'], [8, 'U'], [12, 'D'], [14, 'U']];
    const strumHigh = [[0, 'D'], [4, 'D'], [6, 'U'], [10, 'U'], [12, 'D'], [14, 'U']];

    const push = (B, step, steps, m, v, extra) =>
      ev.push(Object.assign({ part: 'chords', inst, t: song.t(B.b, step) + r.gauss() * 0.003, d: steps * song.stepSec, m, v: clamp(v, 0.05, 1) }, extra || {}));

    // sustained instruments: merge repeated chords into one long note
    const sustained = (instName, center, maxNotes, isPad) => {
      let run = null, pv = null;
      for (const B of song.barInfo) {
        const quiet = isPad && B.type === 'intro' && B.I < 0.3;
        if (quiet) { run = null; continue; }
        const vel = (B.type === 'intro' ? 0.65 : B.type === 'C' ? 0.75 : 0.85) + B.I * 0.15;
        if (run && run.sym === B.sym && run.sec === B.sec) { run.e.d += song.barSec; continue; }
        const v = T.voiceChord(B.pcs, center, pv, maxNotes);
        pv = v;
        const e = { part: 'chords', inst: instName, t: song.t(B.b, 0), d: song.barSec + 0.04, m: v, v: vel, bright: 0.3 + 0.7 * B.I };
        ev.push(e);
        run = { sym: B.sym, sec: B.sec, e };
      }
    };

    if (inst === 'strings' || inst === 'darkpad' || inst === 'pad') {
      sustained(inst, CENTER[inst], inst === 'darkpad' ? 4 : 5, false);
    } else {
      for (const B of song.barInfo) {
        const I = B.I;
        const soft = B.type === 'intro' ? 0.75 : B.type === 'C' ? 0.8 : 1;
        if (inst === 'guitar') {
          const v = T.guitarVoicing(B.pcs, B.rootPc, 6);
          const strums = I < 0.35 || B.type === 'intro' ? strumLow : I < 0.65 ? strumMid : strumHigh;
          strums.forEach(([s, dir], i) => {
            const nextS = i + 1 < strums.length ? strums[i + 1][0] : 16;
            const notes = dir === 'D' ? v : v.slice(-4).reverse();
            const vel = (dir === 'D' ? 0.85 : 0.6) * soft * (s % 8 === 0 ? 1 : 0.9);
            const t0 = song.t(B.b, s) + r.gauss() * 0.003;
            notes.forEach((m, k) => ev.push({ part: 'chords', inst, t: t0 + k * (dir === 'D' ? 0.011 : 0.008), d: (nextS - s) * song.stepSec, m, v: vel * (0.9 + 0.2 * r.float()) }));
          });
          continue;
        }
        const v = T.voiceChord(B.pcs, CENTER[inst] || 62, prev, inst === 'piano' ? 4 : 5);
        prev = v;
        let p, roll = 0, bassNote = null, legato = 1;
        if (inst === 'piano') {
          if (key === 'cinematic') {
            p = B.type === 'B' && I > 0.5 ? 'x.......x.......' : 'x...............';
            roll = 0.03;
            bassNote = 36 + T.mod12(B.rootPc - 36);
          } else if (key === 'corporate') {
            p = I < 0.45 || B.type === 'intro' ? 'x...x...x...x...' : 'x.x.x.x.x.x.x.x.';
            legato = 0.85;
          } else if (key === 'chill' || key === 'hiphop') {
            p = epPat; roll = 0.015;
          } else {
            p = I < 0.4 || B.type === 'intro' ? pianoPats[0] : I < 0.7 ? pianoPats[1] : pianoPats[2];
          }
        } else if (inst === 'ep') {
          p = epPat; roll = 0.014;
        } else if (inst === 'pluck') {
          p = I < 0.4 || B.type === 'intro' ? '..x.......x.....' : '..x...x...x...x.';
          legato = 0.5;
        } else p = 'x...............';
        const hits = pat(p);
        hits.forEach((n, i) => {
          const nextS = i + 1 < hits.length ? hits[i + 1].s : 16;
          const accent = n.s % 4 === 0 ? 1 : 0.85;
          push(B, n.s, (nextS - n.s) * legato, v, (0.62 + 0.25 * I) * accent * soft * (inst === 'pluck' ? 0.9 : 1), { roll });
          if (bassNote !== null && i === 0) push(B, 0, 16, [bassNote, bassNote + 12], 0.55 * soft, { roll: 0 });
        });
      }
    }

    if (song.inst.pad) sustained(song.inst.pad, CENTER[song.inst.pad] || 62, 4, true);
  }

  // ------------------------------------------------------------------ melody
  function makeRhythm(r, tmpl, dens) {
    const steps = [];
    for (let s = 0; s < 16; s++) {
      const p = s === 0 ? 0.85 : clamp(tmpl[s] * dens, 0, 0.95);
      if (r.chance(p)) steps.push(s);
    }
    if (steps.length < 2) {
      if (!steps.includes(0)) steps.unshift(0);
      if (!steps.includes(8)) steps.push(8);
      steps.sort((a, b) => a - b);
    }
    return steps.map((s, i) => ({ s, d: (i + 1 < steps.length ? steps[i + 1] : 16) - s }));
  }
  function varyRhythm(r, m) {
    const out = m.map((n) => ({ s: n.s, d: n.d }));
    if (out.length > 2 && r.chance(0.5)) {
      const i = r.int(1, out.length - 1);
      out[i - 1].d += out[i].d;
      out.splice(i, 1);
    } else {
      const long = out.findIndex((n) => n.d >= 4);
      if (long >= 0) {
        const n = out[long];
        const half = Math.floor(n.d / 2);
        out.splice(long + 1, 0, { s: n.s + half, d: n.d - half });
        n.d = half;
      }
    }
    return out;
  }
  function cadence(r, m, final) {
    const first = m.filter((n) => n.s < 8).slice(0, final ? 2 : 3).map((n) => ({ s: n.s, d: n.d }));
    if (!first.length) return [{ s: 0, d: 12 }];
    const lastN = first[first.length - 1];
    lastN.d = (final ? 14 : 12) - lastN.s;
    if (lastN.d < 2) lastN.d = 2;
    return first;
  }

  function makePhrase(song, r, type, sec, inst) {
    const st = song.style;
    const [lo, hi] = INST_RANGE[inst];
    const tmpl = MEL_T[st.melT];
    const dens = st.melDensity * (0.55 + 0.75 * sec.I) * (type === 'B' ? 1.1 : 0.9);
    const mA = makeRhythm(r, tmpl, dens), mB = makeRhythm(r, tmpl, dens);
    const second = r.chance(0.5) ? varyRhythm(r, mA) : mB;
    const plan = [mA, second, mA, cadence(r, mA, false), mA, second, r.chance(0.5) ? mA : varyRhythm(r, mA), cadence(r, mA, true)];
    if (st.melRest && r.chance(st.melRest)) { plan[1] = []; plan[5] = []; }

    const out = [];
    let prev = null, lastLeap = 0, repeat = 0, motifRef = null;
    const prog = sec.prog;
    for (let k = 0; k < 8; k++) {
      const rh = plan[k];
      const chord = T.parseChord(prog[k % prog.length]);
      const pcs = chord.tones.map((t) => T.mod12(song.keyPc + chord.root + t));
      const cscale = T.chordScale(song.scalePcs, pcs, song.keyPc);
      const useRef = rh === mA && motifRef;
      const pitches = [];
      rh.forEach((n, i) => {
        const strong = n.s % 8 === 0 || n.d >= 4;
        const phraseEnd = (k === 3 || k === 7) && i === rh.length - 1;
        let allowed = strong || phraseEnd ? pcs : cscale;
        if (k === 7 && phraseEnd) allowed = pcs.includes(song.keyPc) ? [song.keyPc] : [T.mod12(song.keyPc + chord.root)];
        const p = ((k % 4) + n.s / 16) / 4;
        const target = lo + (hi - lo) * ((type === 'B' ? 0.5 : 0.33) + 0.3 * Math.sin(Math.PI * p));
        let motifInt = null, anchor = null;
        if (useRef) {
          if (i === 0) anchor = motifRef[0];
          else if (motifRef[i] != null && motifRef[i - 1] != null) motifInt = motifRef[i] - motifRef[i - 1];
        }
        let best = null, bestC = Infinity;
        for (let c = lo; c <= hi; c++) {
          if (!allowed.includes(T.mod12(c))) continue;
          let cost;
          if (prev === null) cost = Math.abs(c - target) * 0.3;
          else {
            const d = c - prev, ad = Math.abs(d);
            cost = ad === 0 ? 1.0 : ad <= 2 ? 0 : ad <= 4 ? 0.7 : ad <= 7 ? 1.8 : 4.5;
            cost += Math.abs(c - target) * 0.08;
            if (motifInt !== null) cost += Math.abs(d - motifInt) * 0.45;
            if (Math.abs(lastLeap) > 4 && Math.sign(d) === Math.sign(lastLeap)) cost += 1.5;
            if (repeat >= 2 && ad === 0) cost += 2.5;
          }
          if (anchor !== null) cost += Math.abs(c - anchor) * 0.35;
          cost += r.float() * 1.1;
          if (cost < bestC) { bestC = cost; best = c; }
        }
        if (best === null) best = Math.round((lo + hi) / 2);
        if (prev !== null) {
          lastLeap = best - prev;
          repeat = best === prev ? repeat + 1 : 0;
        }
        prev = best;
        pitches.push(best);
        out.push({ bar: k, s: n.s, d: n.d, m: best, v: (strong ? 0.85 : 0.7) + r.float() * 0.12 });
      });
      if (rh === mA && !motifRef) motifRef = pitches;
    }
    return out;
  }

  const LEGATO = { whistle: 0.92, flute: 0.95, horn: 0.97, strlead: 1.0, lead: 0.85, piano: 1, bell: 1, marimba: 1, pluck: 0.8, ep: 1 };

  function genMelody(song, r) {
    const inst = song.inst.melody;
    const phrases = {};
    let lastNote = null;
    for (const sec of song.sections) {
      let type = sec.type;
      if (type === 'intro' || type === 'C') continue;
      if (type === 'outro') {
        if (!(sec.bars >= 4 && phrases.A && r.chance(0.5))) continue;
      }
      const key = type === 'outro' ? 'A' : type;
      if (!phrases[key]) phrases[key] = makePhrase(song, r, key, sec, inst);
      const ph = phrases[key];
      const lift = type === 'B' && sec.occ > 0 && sec.I > 0.8 && INST_RANGE[inst][1] + 12 <= 96 && r.chance(0.3) ? 12 : 0;
      for (const n of ph) {
        if (n.bar >= sec.bars || (type === 'outro' && n.bar >= 4)) continue;
        const e = {
          part: 'melody', inst,
          t: song.t(sec.start + n.bar, n.s) + r.gauss() * 0.004,
          d: n.d * song.stepSec * (LEGATO[inst] || 0.9),
          m: n.m + lift,
          v: n.v * (type === 'outro' ? 0.8 : 1),
        };
        if (lastNote && Math.abs(lastNote.t + lastNote.d - e.t) < 0.06) e.glideFrom = lastNote.m;
        song.events.push(e);
        lastNote = e;
      }
    }
    song.lastMelody = lastNote;
  }

  // ------------------------------------------------------------------ extras (arps, fx, texture)
  function genExtras(song, r) {
    const st = song.style, ev = song.events;
    const add = (inst, t, d, m, v, extra) => ev.push(Object.assign({ part: 'extras', inst, t, d, m, v: clamp(v, 0.05, 1) }, extra || {}));
    const arp = song.inst.arp;
    const marPat = r.pick(['x..x..x.x..x..x.', 'x.x..x.x.x..x.x.', 'x..x..x...x.x...']);
    let arpPrev = null;

    for (const B of song.barInfo) {
      const I = B.I, type = B.type;
      if (!arp) break;
      if (arp === 'ostinato') {
        if (!(type === 'B' || (type === 'A' && I > 0.35) || (type === 'C' && I > 0.3) || (type === 'intro' && I > 0.55))) continue;
        const root = 45 + T.mod12(B.rootPc - 45);
        const fifth = root + 7, oct = root + 12;
        const notes = [root, root, fifth, root, oct, root, fifth, root];
        const sixteenth = type === 'B' && I > 0.5;
        for (let s = 0; s < 16; s += sixteenth ? 1 : 2) {
          const m = sixteenth ? notes[s % 8] : notes[(s / 2) % 8];
          add('stacc', song.t(B.b, s), song.stepSec * (sixteenth ? 0.9 : 1.6), m, (s % 4 === 0 ? 0.9 : 0.6) * (0.6 + 0.4 * I));
        }
      } else if (arp === 'harp') {
        if (!(type !== 'intro' || I > 0.25)) continue;
        const v = T.voiceChord(B.pcs, 62, null, 3);
        const tones = [v[0] - 12, v[1] - 12, v[2] - 12, v[0], v[1], v[2]].sort((a, b) => a - b);
        const order = type === 'B' || I > 0.5 ? [0, 1, 2, 3, 4, 5, 4, 3] : [0, 2, 4, 2];
        const step = 16 / order.length;
        order.forEach((idx, i) => add('harp', song.t(B.b, i * step), song.stepSec * step * 2, tones[idx], 0.45 + 0.15 * I + (i === 0 ? 0.1 : 0)));
      } else if (arp === 'synth') {
        if (!((type === 'B' && I > 0.4) || (type === 'A' && I > 0.7))) continue;
        const v = T.voiceChord(B.pcs, 74, arpPrev, 3);
        arpPrev = v;
        const seq = [v[0], v[1], v[2], v[1] , v[0] + 12, v[2], v[1], v[2]];
        for (let s = 0; s < 16; s++) add('pluck', song.t(B.b, s), song.stepSec * 0.8, seq[s % 8], s % 4 === 0 ? 0.55 : 0.35);
      } else if (arp === 'marimba') {
        if (!(type === 'B' || (type === 'A' && I > 0.5) || (type === 'intro' && I > 0.6))) continue;
        const cands = [];
        for (let m = 67; m <= 84; m++) if (B.pcs.includes(T.mod12(m))) cands.push(m);
        let cur = arpPrev && arpPrev[0] ? arpPrev[0] : cands[Math.floor(cands.length / 2)];
        for (const n of pat(marPat)) {
          const near = cands.filter((m) => m !== cur && Math.abs(m - cur) <= 7);
          cur = near.length ? r.pick(near) : r.pick(cands);
          add('marimba', song.t(B.b, n.s), song.stepSec * 2, cur, 0.45 + 0.15 * n.v);
        }
        arpPrev = [cur];
      } else if (arp === 'mguitar') {
        if (!(type === 'A' || type === 'B' || type === 'outro' || (type === 'intro' && I > 0.35))) continue;
        const v = T.guitarVoicing(B.pcs, B.rootPc, 6);
        const order = [0, 2, 3, 2, 4, 2, 3, 2];
        order.forEach((idx, i) => add('mguitar', song.t(B.b, i * 2), song.stepSec * 1.8, v[Math.min(idx, v.length - 1)], i % 2 ? 0.5 : 0.7));
      } else if (arp === 'tick') {
        if (!(type === 'A' || type === 'B' || type === 'C') || I < 0.25) continue;
        const hiNote = 84 + T.mod12(song.keyPc - 84);
        const p = type === 'B' ? 'x.o.x.o.x.o.x.o.' : 'x...o...x...o...';
        for (const n of pat(p)) add('bell', song.t(B.b, n.s), song.stepSec * 2, n.v === 1 ? hiNote : hiNote + 1, 0.18 + 0.1 * n.v);
      }
    }

    // transitions
    const fx = st.fx || [];
    song.sections.forEach((sec, i) => {
      if (i === 0) return;
      const prev = song.sections[i - 1];
      if (sec.type !== 'B' || prev.type === 'B') return;
      const t = song.t(sec.start, 0);
      if (fx.includes('rev')) add('revcrash', t, 0, 0, 0.8, { endAt: true });
      if (fx.includes('impact') && sec.I > 0.4) add('impact', t, 0, 0, 0.8);
    });

    if (st.vinyl || (song.styleKey === 'hiphop' && song.inst.drums === 'boombap')) add('vinyl', 0, song.duration, 0, 1);
  }

  // ------------------------------------------------------------------ ending
  function genEnding(song, r) {
    const st = song.style, ev = song.events;
    const t = song.endT;
    const d = Math.max(0.8, song.tail - 0.3);
    const finalSym = song.variant.final || (song.minor ? 'i' : 'I');
    const ch = T.parseChord(finalSym);
    const pcs = ch.tones.map((x) => T.mod12(song.keyPc + ch.root + x));
    const rootPc = T.mod12(song.keyPc + ch.root);
    const lastBar = song.barInfo[song.barInfo.length - 1];

    const chordInst = song.inst.chords;
    if (chordInst === 'guitar') {
      T.guitarVoicing(pcs, rootPc, 6).forEach((m, k) => ev.push({ part: 'chords', inst: 'guitar', t: t + k * 0.02, d, m, v: 0.75 }));
    } else {
      const center = CENTER[chordInst] || 62;
      ev.push({ part: 'chords', inst: chordInst, t, d, m: T.voiceChord(pcs, center, null, 5), v: 0.75, roll: chordInst === 'piano' || chordInst === 'ep' ? 0.03 : 0, bright: 0.5 });
      if (chordInst === 'piano' && song.styleKey === 'cinematic') {
        const b = 36 + T.mod12(rootPc - 36);
        ev.push({ part: 'chords', inst: 'piano', t, d, m: [b, b + 12], v: 0.6 });
      }
    }
    if (song.inst.pad) ev.push({ part: 'chords', inst: song.inst.pad, t, d, m: T.voiceChord(pcs, CENTER[song.inst.pad] || 62, null, 4), v: 0.7, bright: 0.4 });

    const bassM = st.bassLow + T.mod12(rootPc - st.bassLow);
    ev.push({ part: 'bass', inst: song.inst.bass, t, d: d * 0.8, m: bassM, v: 0.9 });

    if (song.lastMelody) {
      const [lo, hi] = INST_RANGE[song.inst.melody];
      let best = null;
      for (let m = lo; m <= hi; m++) if (T.mod12(m) === song.keyPc && (best === null || Math.abs(m - song.lastMelody.m) < Math.abs(best - song.lastMelody.m))) best = m;
      if (best !== null) ev.push({ part: 'melody', inst: song.inst.melody, t, d: d * 0.7, m: best, v: 0.75 });
    }

    if (lastBar && song.kickSteps[lastBar.b] && song.kickSteps[lastBar.b].length) {
      ev.push({ part: 'drums', inst: 'kick', t, v: 0.9 });
      if (song.inst.drums !== 'trap' && song.inst.drums !== 'boombap') ev.push({ part: 'drums', inst: 'crash', t, v: 0.7 });
    }
    if ((st.fx || []).includes('impact')) ev.push({ part: 'extras', inst: 'impact', t, d: 0, m: 0, v: 0.7 });
  }

  MG.compose = compose;
  MG.OFFSET = OFFSET;
})();
