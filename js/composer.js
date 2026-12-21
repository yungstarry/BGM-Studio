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
    rhodes: [60, 82], glock: [74, 94], vibes: [65, 86], kalimba: [67, 86], guitar: [60, 81],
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
    launch: [1, 0, .5, .2, .3, 0, .8, 0, .7, 0, .5, .2, .3, 0, .7, .2],
  };

  /** The bar right before a drop: the music cuts out for its last beat to make the drop hit harder. */
  const preDrop = (B) => !!(B.last && B.next && B.next.type === 'B' && B.type !== 'B');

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

  /** Launch / trailer form: a short intro, then builds and drops; always ends on a drop (then the stinger). */
  function buildLaunchStructure(bars) {
    if (bars <= 4) return [{ type: 'B', bars }];
    if (bars < 10) return [{ type: 'A', bars: bars - 4 }, { type: 'B', bars: 4 }];
    const intro = 2;
    const n4 = Math.floor((bars - intro) / 4), r = (bars - intro) % 4;
    const cyc = ['A', 'B', 'B', 'C', 'A', 'B', 'B'];
    const units = [];
    for (let i = 0; i < n4; i++) units.push(cyc[i % cyc.length]);
    if (units[units.length - 1] !== 'B') units[units.length - 1] = 'B';
    const secs = [{ type: 'intro', bars: intro }];
    for (const u of units) {
      const prev = secs[secs.length - 1];
      if (prev.type === u && u === 'B' && prev.bars < 8) prev.bars += 4;
      else secs.push({ type: u, bars: 4 });
    }
    const firstA = secs.find((x) => x.type === 'A') || secs[1];
    firstA.bars += r; // leftover bars make the first build longer
    return secs;
  }

  // ------------------------------------------------------------------ main
  function compose(settings) {
    // a mood + one of its flavours (sub-styles); flavour 0 is the mood itself
    const st = MG.flavored(settings.style, settings.flavor);
    const seed = settings.seed;
    // "new drums", "new melody"...: re-rolls only that part's random stream
    const rs = settings.reseed || {};
    const R = (l) => new RNG(rs[l] ? seed + '.' + rs[l] : seed, settings.style + '/' + l);
    const rM = R('main'), rI = R('inst');
    const rP = rs.chords ? R('prog') : rM; // new chords = new progression too

    // the random picks always happen (so other choices stay the same), then optional user overrides
    let variant = rM.pick(st.variants);
    let keyPc = rM.pick(st.keys);
    if (settings.scale === 'major' || settings.scale === 'minor') {
      const minor = settings.scale === 'minor';
      if (variant.minor !== minor) variant = st.variants.find((v) => v.minor === minor) || MG.GENERIC_VARIANTS[settings.scale];
    } else if (settings.scale && MG.GENERIC_VARIANTS[settings.scale]) {
      if (variant.mode !== settings.scale) variant = st.variants.find((v) => v.mode === settings.scale) || MG.GENERIC_VARIANTS[settings.scale];
    }
    if (Number.isInteger(settings.key) && settings.key >= 0 && settings.key < 12) keyPc = settings.key;
    const ending = settings.ending === 'fade' || settings.ending === 'stinger' || settings.ending === 'natural' ? settings.ending : (st.stinger ? 'stinger' : 'natural');
    const scalePcs = T.MODES[variant.mode].map((i) => T.mod12(keyPc + i));

    // ---- fit bars to requested length (exact duration, natural ending)
    let bpm = settings.bpm;
    let barSec = 240 / bpm;
    const usable = settings.duration - OFFSET;
    // a fade-out keeps the music going right to the end; other endings leave room for a final ring-out
    const wantTail = ending === 'fade' ? 0.25 : st.tail;
    const bars = Math.max(1, Math.round((usable - wantTail) / barSec));
    let tail = usable - bars * barSec;
    if (ending === 'fade' ? tail < 0.1 || tail > 1.2 : tail < 1.6 || tail > st.tail + 1.4) {
      tail = ending === 'fade' ? 0.25 : Math.min(st.tail, Math.max(1.6, usable * 0.25));
      barSec = (usable - tail) / bars;
      bpm = 240 / barSec;
    }
    const beatSec = barSec / 4, stepSec = beatSec / 4;
    const swing = st.swing;

    // ---- sections + progressions
    // intro length chosen by the user (seconds -> whole bars); the rest of the song fills the remaining bars
    let introBars = null;
    if (Number.isFinite(settings.intro) && settings.intro >= 0 && bars >= 5) {
      introBars = clamp(Math.round(settings.intro / barSec), 0, bars - 4);
      if (settings.intro > 0 && introBars === 0) introBars = 1;
    }
    const build = st.gap ? buildLaunchStructure : buildStructure;
    let secList;
    if (introBars === null) secList = build(bars);
    else {
      secList = build(bars - introBars).map((x) => Object.assign({}, x));
      // the builder's own intro bars go to the first real section
      let extra = 0;
      secList = secList.filter((x) => (x.type === 'intro' ? ((extra += x.bars), false) : true));
      if (!secList.length) secList = [{ type: 'B', bars: 0 }];
      secList[0].bars += extra;
      if (introBars > 0) secList.unshift({ type: 'intro', bars: introBars });
    }
    const progs = {};
    progs.A = rP.pick(variant.progs.A);
    progs.B = rP.chance(0.25) ? progs.A : rP.pick(variant.progs.B);
    progs.C = variant.progs.C ? rP.pick(variant.progs.C) : progs.A;
    progs.intro = rP.chance(0.5) ? progs.A : progs.B;
    progs.outro = rP.chance(0.5) ? progs.A : progs.B;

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
      settings, style: st, styleKey: settings.style, seed, name, flavorName: st.fname, flavorIndex: st.flavorIndex, introBars,
      bpm, barSec, beatSec, stepSec, swing, bars, tail,
      duration: settings.duration, endT: OFFSET + bars * barSec,
      keyPc, minor: variant.minor, mode: variant.mode, scalePcs, variant, ending,
      fadeOut: ending === 'fade' ? Math.min(6, Math.max(2.5, settings.duration * 0.15)) : 0,
      sections, barInfo, inst, events: [], kickSteps: [],
    };
    song.t = (bar, step) => {
      const i = Math.floor(step), frac = step - i;
      let off = i * stepSec + frac * stepSec;
      if (i % 2 === 1) off += stepSec * (swing - 0.5) * 2;
      return OFFSET + bar * barSec + off;
    };
    const MODE_NAMES = { dorian: ' dorian', mixolydian: ' mixolydian', lydian: ' lydian', phrygian: ' phrygian' };
    song.keyName = T.NOTE_NAMES[keyPc] + (MODE_NAMES[variant.mode] || (variant.minor ? ' minor' : ' major'));

    // Every part has its own random stream, so turning one instrument off
    // never changes what the others play.
    genDrums(song, R('drums'));
    genBass(song, R('bass'));
    genChords(song, R('chords'));
    genMelody(song, R('melody'));
    genExtras(song, R('extras'));
    genEnding(song, R('ending'));

    // key change: the last chorus (and the ending) moves up a whole step
    song.lift = null;
    if (settings.lift) {
      const lastB = song.sections.slice(1).reverse().find((x) => x.type === 'B');
      if (lastB && song.sections.length >= 3 && lastB.start >= bars * 0.4) {
        const tl = song.t(lastB.start, 0) - 0.02, shift = 2;
        const NOPITCH = new Set(['vinyl', 'impact', 'revcrash']);
        for (const ev of song.events) {
          if (ev.part === 'drums' || ev.t < tl || NOPITCH.has(ev.inst) || ev.m == null) continue;
          ev.m = Array.isArray(ev.m) ? ev.m.map((m) => m + shift) : ev.m + shift;
          if (ev.glideFrom != null) ev.glideFrom += shift;
        }
        song.lift = { t: tl, shift, keyName: T.NOTE_NAMES[T.mod12(keyPc + shift)] + (variant.minor ? ' minor' : ' major') };
      }
    }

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

  KITS.launch = {
    setup: (r) => ({ ride: r.chance(0.35), hatA: r.pick(['x.o.x.o.x.o.x.o.', '..o...o...o...o.']) }),
    level(B) {
      if (B.type === 'intro') return B.I > 0.4 ? 1 : 0;
      if (B.type === 'C' || B.type === 'outro') return 1;
      if (B.type === 'A') return 2;
      return 3;
    },
    bar(c, s) {
      const { lvl, B, r } = c;
      const gap = preDrop(B);
      const cut = gap ? 12 : 16;
      if (lvl === 1) {
        if (B.type !== 'intro') c.line('kick', 'x.......x.......', 0.7, 0, cut);
        c.line('hat', 'x.o.x.o.x.o.x.o.', 0.45, 0, cut);
      } else if (lvl === 2) {
        // build: steady kick, claps, then a snare roll that speeds up into the drop
        const buildBar = B.bis >= B.sec.bars - 2;
        c.line('kick', 'x...x...x...x...', 0.85, 0, cut);
        c.line('clap', '....x.......x...', 0.85, 0, cut);
        c.line('hat', s.hatA, 0.75, 0, cut);
        if (buildBar && B.sec.bars >= 2) {
          const k = B.bis - (B.sec.bars - 2); // 0 or 1
          if (k === 0) c.roll('snare', 0, 16, 0.5, 0.3, 0.55);
          else { c.roll('snare', 0, 8, 1, 0.5, 0.75); c.roll('snare', 8, 12, 2, 0.75, 1); }
        }
      } else {
        // drop: four on the floor, big claps, open hats on the off-beats
        c.line('kick', 'x...x...x...x...', 1, 0, cut);
        c.line('clap', '....x.......x...', 1, 0, cut);
        c.line('snare', '....x.......x...', 0.55, 0, cut);
        c.line('ohat', '..x...x...x...x.', 0.75, 0, cut);
        c.line('hat', B.I > 0.6 ? 'xgogxgogxgogxgog' : 'x.o.x.o.x.o.x.o.', 0.7, 0, cut);
        if (s.ride && B.I > 0.7) c.line('ride', 'x...x...x...x...', 0.55, 0, cut);
        if (B.I > 0.75 && B.bis % 2 === 1) c.line('tamb', '....x.......x...', 0.6, 0, cut);
        if (gap) c.roll('snare', 8, 12, 2, 0.6, 1);
        else if (B.bis % 4 === 3 && !B.last && r.chance(0.6)) c.roll('snare', 12, 16, 1, 0.4, 0.8);
      }
    },
  };

  // ---- more grooves (used by the flavours)
  const lvl3 = (B) => {
    // shared energy map: intros/breaks light, verses medium, choruses full
    const I = B.I;
    if (B.type === 'intro') return I > 0.35 ? 1 : 0;
    if (B.type === 'C' || B.type === 'outro') return 1;
    if (B.type === 'A') return I < 0.25 ? 1 : 2;
    return I < 0.3 ? 2 : 3;
  };
  Object.assign(KITS, {
    house: {
      setup: (r) => ({ hats16: r.chance(0.5), perc: r.pick(['...x..x....x..x.', '..x.....x.x.....', '......x.......x.']) }),
      level: lvl3,
      bar(c, s) {
        const { lvl, B, fill } = c;
        const cut = fill ? 12 : 16;
        if (lvl === 1) {
          if (B.type !== 'intro') c.line('kick', 'x...x...x...x...', 0.75, 0, cut);
          c.line('ohat', '..o...o...o...o.', 0.6, 0, cut);
          return;
        }
        c.line('kick', 'x...x...x...x...', 1, 0, cut);
        c.line('clap', '....x.......x...', lvl === 3 ? 1 : 0.85, 0, cut);
        c.line('ohat', '..x...x...x...x.', 0.8, 0, cut);
        if (lvl === 3) {
          c.line('hat', s.hats16 ? 'gogggogggogggogg' : 'x.o.x.o.x.o.x.o.', 0.55, 0, cut);
          c.line('shaker', 'gogogogogogogogo', 0.6, 0, cut);
          c.line('rim', s.perc, 0.6, 0, cut);
        }
        if (fill) c.roll('clap', 12, 16, 1, 0.4, 0.9);
      },
    },
    indie: {
      setup: (r) => ({
        kA: r.pick(['x.......x.x.....', 'x.....x.x.......', 'x.......x.....x.', 'x..x....x.x.....']),
        ride: r.chance(0.35),
      }),
      level: lvl3,
      bar(c, s) {
        const { lvl, B, fill } = c;
        const cut = fill ? 12 : 16;
        if (lvl === 1) {
          c.line('kick', 'x.......x.......', 0.7, 0, cut);
          c.line('rim', '....x.......x...', 0.6, 0, cut);
          c.line('hat', 'x.x.x.x.x.x.x.x.', 0.5, 0, cut);
        } else {
          c.line('kick', B.bis % 4 === 3 ? 'x.......x.x...x.' : s.kA, 1, 0, cut);
          c.line('snare', '....x.......x...', 1, 0, cut);
          if (lvl === 3 && s.ride) c.line('ride', 'x.o.x.o.x.o.x.o.', 0.7, 0, cut);
          else c.line(lvl === 3 ? 'ohat' : 'hat', lvl === 3 ? 'o.o.o.o.o.o.o.o.' : 'x.o.x.o.x.o.x.o.', lvl === 3 ? 0.5 : 0.85, 0, cut);
          if (lvl === 3) c.line('tamb', '....x.......x...', 0.5, 0, cut);
        }
        if (fill) for (let k = 12; k < 16; k++) c.hit(k < 14 ? 'tomHi' : 'tomLo', k, 0.6 + 0.1 * (k - 12));
      },
    },
    funk: {
      setup: (r) => ({
        kA: r.pick(['x.........x..x..', 'x..x......x.....', 'x......x..x.....', 'x.x.......x..x..']),
        ghosts: r.pick([[7, 9, 15], [3, 10, 14], [6, 9, 11], [7, 10, 13]]),
      }),
      level: lvl3,
      bar(c, s) {
        const { lvl, B, fill, r } = c;
        const cut = fill ? 12 : 16;
        if (lvl === 1) {
          c.line('hat', 'x.o.x.o.x.o.x.o.', 0.55, 0, cut);
          c.line('rim', '....x.......x...', 0.5, 0, cut);
          return;
        }
        c.line('kick', s.kA, 1, 0, cut);
        c.line('snare', '....x.......x...', 1, 0, cut);
        for (const g of s.ghosts) if (g < cut && r.chance(0.8)) c.hit('snare', g, 0.22);
        c.line('hat', lvl === 3 ? 'xgogxgogxgogxgog' : 'x.o.x.o.x.o.x.o.', 0.85, 0, cut);
        if (lvl === 3 && B.bis % 2 === 1) c.hit('ohat', 14, 0.6);
        if (lvl === 3 && B.I > 0.7) c.line('tamb', '..o...o...o...o.', 0.45, 0, cut);
        if (fill) c.roll('snare', 12, 16, 1, 0.4, 0.9);
      },
    },
    stomp: {
      setup: (r) => ({ dbl: r.chance(0.5) }),
      level: lvl3,
      bar(c, s) {
        const { lvl, B, fill } = c;
        const cut = fill ? 12 : 16;
        if (lvl === 1) {
          c.line('clap', '....x.......x...', 0.75, 0, cut);
          c.line('kick', 'x.......x.......', 0.6, 0, cut);
          return;
        }
        c.line('kick', 'x.......x.......', 1, 0, cut);
        c.line('clap', s.dbl ? '....x......ox...' : '....x.......x...', 1, 0, cut);
        c.line('tamb', 'o.o.o.o.o.o.o.o.', lvl === 3 ? 0.75 : 0.5, 0, cut);
        if (lvl === 3) c.line('shaker', 'gogogogogogogogo', 0.5, 0, cut);
        if (lvl === 3 && B.I > 0.7) c.line('snap', '..o.......o.....', 0.6, 0, cut);
        if (fill) c.roll('clap', 12, 16, 1, 0.5, 1);
      },
    },
    afro: {
      setup: (r) => ({
        k: r.pick(['x.....x...x.....', 'x..x....x.......', 'x.....x.x.......', 'x...x...x...x...']),
        rim: r.pick(['...x..x....x..x.', '..x..x....x..x..', '...x..x...x..x..']),
        conga: r.pick(['x..o..o.x..o..o.', '..x.o.x...x.o.x.', 'o.x...o.o.x...o.']),
      }),
      level: lvl3,
      bar(c, s) {
        const { lvl, fill } = c;
        const cut = fill ? 12 : 16;
        c.line('shaker', 'xgogxgogxgogxgog', lvl === 1 ? 0.55 : 0.75, 0, 16);
        if (lvl === 1) { c.line('rim', s.rim, 0.5, 0, cut); return; }
        c.line('kick', s.k, 1, 0, cut);
        c.line('rim', s.rim, 0.8, 0, cut);
        c.line('clap', '............x...', 0.85, 0, cut);
        if (lvl === 3) {
          c.line('congaHi', s.conga, 0.7, 0, cut);
          c.line('congaLo', 'x.......x.......', 0.6, 0, cut);
          c.line('snare', '....o.......o...', 0.4, 0, cut);
        }
        if (fill) { c.hit('congaHi', 12, 0.8); c.hit('congaHi', 13, 0.7); c.hit('congaLo', 14, 0.9); c.hit('congaLo', 15, 0.8); }
      },
    },
    dembow: {
      setup: () => ({}),
      level: lvl3,
      bar(c) {
        const { lvl, fill } = c;
        const cut = fill ? 12 : 16;
        if (lvl === 1) { c.line('kick', 'x...x...x...x...', 0.6, 0, cut); c.line('hat', 'x.o.x.o.x.o.x.o.', 0.45, 0, cut); return; }
        c.line('kick', 'x...x...x...x...', 1, 0, cut);
        c.line('snare', '...x..x....x..x.', 0.9, 0, cut);
        c.line('hat', lvl === 3 ? 'xgogxgogxgogxgog' : 'x.o.x.o.x.o.x.o.', 0.65, 0, cut);
        if (lvl === 3) c.line('rim', '..x.......x.....', 0.5, 0, cut);
        if (fill) c.roll('snare', 12, 16, 1, 0.4, 0.9);
      },
    },
    halftime: {
      setup: (r) => ({ kA: r.pick(['x.........x.....', 'x......x..x.....', 'x.........x..x..']), rolls: r.chance(0.6) }),
      level: lvl3,
      bar(c, s) {
        const { lvl, fill, r } = c;
        const cut = fill ? 12 : 16;
        if (lvl === 1) { c.line('hat', 'x...x...x...x...', 0.5, 0, cut); c.line('kick', 'x...............', 0.7, 0, cut); return; }
        c.line('kick', s.kA, 1, 0, cut);
        c.line('snare', '........x.......', 1, 0, cut);
        c.line('clap', '........x.......', 0.6, 0, cut);
        if (lvl === 3) {
          c.line('hat', 'x.o.x.o.x.o.x.o.', 0.8, 0, cut);
          if (s.rolls && r.chance(0.4)) c.roll('hat', 12, 16, 2, 0.35, 0.75);
        } else c.line('hat', 'x...x...x...x...', 0.7, 0, cut);
        if (fill) c.roll('snare', 12, 16, 2, 0.4, 1);
      },
    },
    dnb: {
      setup: (r) => ({ kA: r.pick(['x.........x.....', 'x.........x..x..', 'x.x.......x.....']) }),
      level: lvl3,
      bar(c, s) {
        const { lvl, fill, r } = c;
        const cut = fill ? 12 : 16;
        if (lvl === 1) { c.line('hat', 'x.o.x.o.x.o.x.o.', 0.5, 0, cut); c.line('ride', 'x...x...x...x...', 0.35, 0, cut); return; }
        c.line('kick', s.kA, 1, 0, cut);
        c.line('snare', '....x.......x...', 1, 0, cut);
        if (r.chance(0.5)) c.hit('snare', 7, 0.25);
        c.line('hat', lvl === 3 ? 'xgogxgogxgogxgog' : 'x.o.x.o.x.o.x.o.', 0.7, 0, cut);
        if (lvl === 3) c.line('ride', 'x...x...x...x...', 0.45, 0, cut);
        if (fill) c.roll('snare', 12, 16, 1, 0.5, 1);
      },
    },
    minimal: {
      setup: (r) => ({ rim: r.chance(0.6) }),
      level: lvl3,
      bar(c, s) {
        const { lvl } = c;
        c.line('shaker', 'gogogogogogogogo', lvl === 1 ? 0.45 : 0.6, 0, 16);
        if (lvl >= 2) c.line('kick', lvl === 3 ? 'x...x...x...x...' : 'x.......x.......', 0.7, 0, 16);
        if (lvl === 3) c.line(s.rim ? 'rim' : 'snap', '....x.......x...', 0.6, 0, 16);
      },
    },
    none: { setup: () => ({}), level: () => 0, bar() {} },
  });

  const NO_CRASH = new Set(['boombap', 'trap', 'minimal', 'none', 'afro', 'dembow']);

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
      if (newSec && lvl >= 2 && (B.type === 'B' || B.type === 'A') && !NO_CRASH.has(song.inst.drums)) {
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
    const funkPat = mode !== 'funk' ? null : r.pick(['x..o..x.o.x..o..', 'x.ox..o.x..o.xo.', 'x..x.o..x.o..o.o', 'x...o.x.x..o.x..']);
    const afroPat = mode !== 'afro' ? null : r.pick(['x..o..o...x.o...', 'x...o.o...x..o..', 'x.....o.x.o.....', 'x..o......x.o.o.']);
    let last = null, prevPitch = null;

    for (const B of song.barInfo) {
      const type = B.type, I = B.I;
      let on = type === 'A' || type === 'B' || type === 'outro' || (type === 'intro' && I > 0.45);
      let sustain = type === 'C' || (type === 'intro' && on);
      if (mode === 'sub') { on = type !== 'intro' || I > 0.3; sustain = true; }
      if (mode === 'drone') { on = true; sustain = true; }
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
        case 'launch': {
          // drop: driving 8ths that pump with the kick; build: long notes; cut before the drop
          const p = type === 'B' ? (I > 0.55 ? 'x.x.x.x.x.x.x.x.' : 'x.......x.x.x.x.') : 'x.......x.......';
          const hits = pat(p).filter((n) => !(preDrop(B) && n.s >= 12));
          hits.forEach((n, i) => {
            const nextS = i + 1 < hits.length ? hits[i + 1].s : preDrop(B) ? 12 : 16;
            const m = type === 'B' && n.s % 4 === 2 && r.chance(0.12) ? root + 12 : root;
            out(n.s, Math.max(1, (nextS - n.s) * 0.9), m, n.s % 4 === 0 ? 0.95 : 0.8);
          });
          break;
        }
        case 'house':
          if (I < 0.35 || type === 'intro') play('x.......x.......', { approach: 0.3 });
          else play('..o...o...o...o.', { oct: 0.25, approach: 0.3, legato: 0.55 });
          break;
        case 'roots8':
          play(I < 0.4 ? 'x...x...x...x...' : 'x.o.x.o.x.o.x.o.', { approach: 0.3, legato: 0.8 });
          break;
        case 'funk':
          play(I < 0.35 ? 'x.......x..o....' : funkPat, { oct: 0.5, fifth: 0.1, approach: 0.5, legato: 0.5 });
          break;
        case 'afro':
          play(I < 0.3 ? 'x.......x.......' : afroPat, { oct: 0.3, fifth: 0.3, approach: 0.4, legato: 0.7 });
          break;
        case 'oompah':
          play(I < 0.5 ? 'x.......x.......' : 'x...x...x...x...', { fifth: 1, legato: 0.45 });
          break;
        case 'walk': {
          // walking bass: root, chord tones, then a step into the next chord
          const tone = (k) => root + T.mod12(B.pcs[k % B.pcs.length] - B.rootPc);
          if (I < 0.3 || type === 'intro') { out(0, 7, root, 0.85); out(8, 7, tone(2), 0.75); break; }
          const third = tone(1), five = tone(2);
          const line = [root, r.chance(0.5) ? third : five, r.chance(0.5) ? five : root + 12 <= lo + 20 ? root + 12 : third, nextRoot !== root ? approach() : five];
          line.forEach((m, i) => out(i * 4, 3.4, m, i === 0 ? 0.9 : 0.72 + r.float() * 0.08));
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
  const CENTER = { piano: 63, ep: 61, rhodes: 61, pluck: 67, strings: 60, darkpad: 52, pad: 62, supersaw: 63 };

  function genChords(song, r) {
    const st = song.style, inst = song.inst.chords, key = song.styleKey;
    const ev = song.events;
    let prev = null;
    const pianoPats = r.pick([
      ['x.......x.......', 'x.....x.x.......', 'x..x..x...x.....'],
      ['x.......x.......', 'x...x...x...x...', 'x.....x...x.x...'],
    ]);
    const epPat = r.pick(['x.........x.....', 'x.......x.......', 'x.....x...x.....', 'x...............']);
    let arpShape = null, stabPat = null; // picked only when a flavour uses them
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

    if (inst === 'supersaw') {
      const stab = r.pick(['x..x..x...x..x..', 'x..x..x.x..x..x.', 'x.x..x..x.x..x..']);
      for (const B of song.barInfo) {
        const v = T.voiceChord(B.pcs, CENTER.supersaw, prev, 4);
        prev = v;
        const end = preDrop(B) ? 12 : 16;
        if (B.type === 'B') {
          // drop: syncopated stabs, filter wide open
          const hits = pat(stab).filter((n) => n.s < end);
          hits.forEach((n, i) => {
            const nextS = i + 1 < hits.length ? hits[i + 1].s : end;
            push(B, n.s, Math.max(1, (nextS - n.s) * 0.75), v, (n.s % 4 === 0 ? 0.9 : 0.75) * (0.75 + 0.25 * B.I), { bright: 0.85 });
          });
        } else {
          // everywhere else: one held chord per bar, the filter opening up as the build goes on
          const prog = B.type === 'A' ? (B.bis + 1) / B.sec.bars : 0.3;
          push(B, 0, end, v, B.type === 'intro' ? 0.55 : 0.68, { bright: 0.08 + 0.55 * prog * B.I, atk: 0.05 });
        }
      }
    } else if (inst === 'strings' || inst === 'darkpad' || inst === 'pad') {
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
        const cs = st.chordStyle || (inst === 'piano' ? ({ cinematic: 'ballad', corporate: 'pulse', chill: 'lazy', hiphop: 'lazy' }[key] || 'pop')
          : inst === 'ep' || inst === 'rhodes' ? 'lazy' : inst === 'pluck' ? 'pluck' : 'whole');
        if (cs === 'arp') {
          // broken chords: 8ths, 16ths in a full chorus
          if (!arpShape) arpShape = r.pick([[0, 1, 2, 3, 4, 3, 2, 1], [0, 2, 1, 3, 2, 4, 3, 1], [0, 1, 2, 4, 3, 2, 1, 2]]);
          const tones = v.concat([v[0] + 12]);
          const per = B.type === 'B' && I > 0.6 ? 1 : 2;
          for (let s2 = 0; s2 < 16; s2 += per) {
            const m = tones[Math.min(arpShape[(s2 / per) % arpShape.length], tones.length - 1)];
            push(B, s2, per * 1.5, m, (0.5 + 0.25 * I) * (s2 % 4 === 0 ? 1 : 0.8) * soft);
          }
          continue;
        }
        switch (cs) {
          case 'ballad':
            p = B.type === 'B' && I > 0.5 ? 'x.......x.......' : 'x...............';
            roll = 0.03;
            bassNote = 36 + T.mod12(B.rootPc - 36);
            break;
          case 'pulse':
            p = I < 0.45 || B.type === 'intro' ? 'x...x...x...x...' : 'x.x.x.x.x.x.x.x.';
            legato = 0.85;
            break;
          case 'lazy': p = epPat; roll = inst === 'piano' ? 0.015 : 0.014; break;
          case 'pop': p = I < 0.4 || B.type === 'intro' ? pianoPats[0] : I < 0.7 ? pianoPats[1] : pianoPats[2]; break;
          case 'pluck':
            p = I < 0.4 || B.type === 'intro' ? '..x.......x.....' : '..x...x...x...x.';
            legato = 0.5;
            break;
          case 'offbeat':
            p = I < 0.35 || B.type === 'intro' ? '..x.......x.....' : '..x...x...x...x.';
            legato = 0.42;
            break;
          case 'stabs':
            if (!stabPat) stabPat = r.pick(['x..x..x...x..x..', '..x..x....x..x..', 'x.....x...x.x...', '...x..x...x...x.']);
            p = I < 0.35 || B.type === 'intro' ? 'x.......x.......' : stabPat;
            legato = 0.55;
            break;
          default: p = 'x...............';
        }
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

  const LEGATO = { whistle: 0.92, flute: 0.95, horn: 0.97, strlead: 1.0, lead: 0.85, piano: 1, bell: 1, marimba: 1, pluck: 0.8, ep: 1, rhodes: 1, glock: 1, vibes: 1, kalimba: 1, guitar: 0.95 };

  function genMelody(song, r) {
    const inst = song.inst.melody, st = song.style;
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
        if (st.gap && preDrop(song.barInfo[sec.start + n.bar]) && n.s >= 12) continue;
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
        order.forEach((idx, i) => add(st.arpInst || 'harp', song.t(B.b, i * step), song.stepSec * step * 2, tones[idx], 0.45 + 0.15 * I + (i === 0 ? 0.1 : 0)));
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
      if (fx.includes('riser')) {
        const bars = Math.min(prev.bars, sec.I > 0.6 ? 4 : 2);
        const t0 = song.t(sec.start - bars, 0);
        add('riser', t0, t - t0, 48 + T.mod12(song.keyPc - 48), 0.55 + 0.35 * sec.I);
      }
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

    if (song.ending === 'fade') return; // the music just keeps going and fades out
    const chordInst = song.inst.chords;
    if (song.ending === 'stinger') {
      // trailer-style ending: one huge hit, then let the reverb ring out
      const v = T.voiceChord(pcs, CENTER[chordInst] || 62, null, 5);
      ev.push({ part: 'chords', inst: chordInst, t, d: 0.7, m: v, v: 0.95, bright: 0.9 });
      if (song.inst.pad) ev.push({ part: 'chords', inst: song.inst.pad, t, d, m: T.voiceChord(pcs, CENTER[song.inst.pad] || 62, null, 4), v: 0.6, bright: 0.4 });
      const bm = st.bassLow + T.mod12(rootPc - st.bassLow);
      ev.push({ part: 'bass', inst: song.inst.bass, t, d: 0.9, m: bm, v: 1 });
      ev.push({ part: 'bass', inst: 'sub', t, d: Math.min(d, 2), m: bm, v: 0.9 });
      if (song.inst.drums !== 'none') {
        ev.push({ part: 'drums', inst: 'kick', t, v: 1 });
        ev.push({ part: 'drums', inst: 'crash', t, v: 0.9 });
        ev.push({ part: 'drums', inst: 'bigdrum', t, v: 0.9 });
      }
      ev.push({ part: 'extras', inst: 'impact', t, d: 0, m: 0, v: 0.9 });
      return;
    }
    if (chordInst === 'guitar') {
      T.guitarVoicing(pcs, rootPc, 6).forEach((m, k) => ev.push({ part: 'chords', inst: 'guitar', t: t + k * 0.02, d, m, v: 0.75 }));
    } else {
      const center = CENTER[chordInst] || 62;
      ev.push({ part: 'chords', inst: chordInst, t, d, m: T.voiceChord(pcs, center, null, 5), v: 0.75, roll: chordInst === 'piano' || chordInst === 'ep' || chordInst === 'rhodes' ? 0.03 : 0, bright: 0.5 });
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

  /** A short excerpt of a song (for quick previews): events from start..start+len, shifted to 0. */
  function sliceSong(song, start, len) {
    const end = start + len;
    const events = [];
    for (const e of song.events) {
      const d = e.d || 0;
      if (e.t >= start - 0.001 && e.t < end) events.push(Object.assign({}, e, { t: e.t - start + OFFSET }));
      else if (e.t < start && d > 0 && e.t + d > start + 0.05 && e.part !== 'drums') {
        events.push(Object.assign({}, e, { t: OFFSET, d: e.t + d - start, roll: 0 })); // a held chord / pad that is still sounding
      }
    }
    return Object.assign({}, song, {
      events, duration: len, fadeOut: 0.5, tail: 1,
      kickTimes: song.kickTimes.filter((t) => t >= start && t < end).map((t) => t - start + OFFSET),
    });
  }

  MG.compose = compose;
  MG.sliceSong = sliceSong;
  MG.OFFSET = OFFSET;
})();
