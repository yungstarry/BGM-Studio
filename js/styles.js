/* Style (mood) definitions. Chord symbols are roman numerals relative to the key's tonic. */
(function () {
  'use strict';
  const MG = (window.MG = window.MG || {});

  const POP_MAJOR = {
    A: [['I', 'V', 'vi', 'IV'], ['I', 'vi', 'IV', 'V'], ['vi', 'IV', 'I', 'V'], ['I', 'iii', 'IV', 'V'], ['IV', 'I', 'V', 'vi']],
    B: [['IV', 'V', 'I', 'vi'], ['I', 'V', 'vi', 'IV'], ['vi', 'IV', 'I', 'V'], ['IV', 'V', 'vi', 'I'], ['I', 'IV', 'vi', 'V']],
    C: [['ii', 'IV', 'vi', 'V'], ['IV', 'IV', 'V', 'V'], ['vi', 'V', 'IV', 'IV']],
  };

  MG.STYLES = {
    epic: {
      name: 'Adventure / Epic', icon: '⛰️', color: '#f59e0b',
      blurb: 'Big drums, soaring strings & horns',
      bpm: [78, 112], def: 96, swing: 0.5, tail: 3.6,
      keys: [2, 4, 7, 9, 0, 5],
      variants: [{
        mode: 'aeolian', minor: true,
        progs: {
          A: [['i', 'bVI', 'bIII', 'bVII'], ['i', 'bVII', 'bVI', 'bVII'], ['i', 'iv', 'bVI', 'bVII'], ['i', 'bVI', 'iv', 'bVII'], ['i', 'bIII', 'bVII', 'iv']],
          B: [['bVI', 'bVII', 'i', 'i'], ['bVI', 'bIII', 'bVII', 'i'], ['i', 'bVI', 'bIII', 'bVII'], ['iv', 'bVI', 'bVII', 'i'], ['bVI', 'bVII', 'bIII', 'bIII']],
          C: [['bVI', 'bVI', 'bVII', 'bVII'], ['iv', 'iv', 'bVI', 'bVII']],
        },
      }],
      drums: 'epic', bass: ['synthbass'], bassStyle: 'epic', bassLow: 31,
      chords: ['strings'], pad: ['pad'], melody: ['horn', 'strlead', 'horn'], arp: 'ostinato',
      melT: 'epic', melDensity: 0.8, melRest: 0,
      rev: { decay: 3.4, wet: 1.0 }, fx: ['rev', 'impact'], duck: 0,
    },
    chill: {
      name: 'Chill / Lo-fi', icon: '☕', color: '#a78bfa',
      blurb: 'Dusty keys, lazy beats, vinyl warmth',
      bpm: [66, 92], def: 80, swing: 0.6, tail: 3.2, lofi: true,
      keys: [0, 2, 3, 5, 7, 8, 10],
      variants: [
        {
          mode: 'ionian', minor: false, final: 'Imaj9',
          progs: {
            A: [['ii9', 'V9', 'Imaj9', 'Imaj9'], ['Imaj7', 'vi9', 'ii9', 'V9'], ['IVmaj7', 'iii7', 'vi9', 'ii9'], ['Imaj7', 'IVmaj7', 'iii7', 'vi7'], ['IVmaj9', 'V9', 'iii7', 'vi9']],
            B: [['IVmaj7', 'iii7', 'ii9', 'Imaj7'], ['ii9', 'V9', 'Imaj9', 'vi9'], ['IVmaj9', 'Imaj7', 'ii9', 'V9']],
            C: [['IVmaj7', 'IVmaj7', 'iii7', 'vi7']],
          },
        },
        {
          mode: 'dorian', minor: true, final: 'i9',
          progs: {
            A: [['i9', 'iv9', 'bVIImaj7', 'bIIImaj7'], ['i7', 'IV9', 'i7', 'IV9'], ['i9', 'bVImaj7', 'iv9', 'v7'], ['iv9', 'v7', 'i9', 'i9']],
            B: [['bVImaj7', 'v7', 'i9', 'i9'], ['iv9', 'bVIImaj7', 'bIIImaj7', 'bVImaj7'], ['i9', 'iv9', 'bVImaj7', 'v7']],
            C: [['bVImaj7', 'bVImaj7', 'iv9', 'iv9']],
          },
        },
      ],
      drums: 'boombap', bass: ['upright', 'bass', 'sub'], bassStyle: 'lofi', bassLow: 33,
      chords: ['rhodes', 'rhodes', 'piano'], pad: null, melody: ['piano', 'flute', 'vibes', 'rhodes', 'guitar'], arp: null,
      melT: 'chill', melDensity: 0.65, melRest: 0.45,
      rev: { decay: 2.2, wet: 0.8 }, fx: [], vinyl: true, duck: 0.2,
    },
    upbeat: {
      name: 'Upbeat Vlog', icon: '🎉', color: '#f472b6',
      blurb: 'Bright, bouncy & feel-good',
      bpm: [108, 130], def: 120, swing: 0.5, tail: 2.4,
      keys: [0, 2, 4, 5, 7, 9],
      variants: [{ mode: 'ionian', minor: false, progs: POP_MAJOR }],
      drums: 'pop', bass: ['bass', 'synthbass', 'bass'], bassStyle: 'pop', bassLow: 33,
      chords: ['piano', 'guitar'], pad: ['pad'], melody: ['pluck', 'glock', 'whistle', 'marimba', 'kalimba'], arp: 'synth',
      melT: 'pop', melDensity: 0.9, melRest: 0.1,
      rev: { decay: 1.8, wet: 0.7 }, fx: ['rev'], duck: 0.35,
    },
    cinematic: {
      name: 'Cinematic / Emotional', icon: '🎬', color: '#60a5fa',
      blurb: 'Piano, strings & big emotional swells',
      bpm: [58, 82], def: 70, swing: 0.5, tail: 4.2,
      keys: [0, 2, 4, 5, 7, 9, 10],
      variants: [
        {
          mode: 'ionian', minor: false,
          progs: {
            A: [['I', 'V', 'vi', 'IV'], ['vi', 'IV', 'I', 'V'], ['I', 'iii', 'vi', 'IV'], ['IV', 'I', 'V', 'vi'], ['I', 'Vsus4', 'vi', 'IVadd9']],
            B: [['IV', 'V', 'vi', 'vi'], ['vi', 'IV', 'I', 'V'], ['IV', 'I', 'V', 'vi'], ['IVadd9', 'V', 'iii', 'vi']],
            C: [['IV', 'IV', 'I', 'I'], ['vi', 'V', 'IV', 'IV']],
          },
        },
        {
          mode: 'aeolian', minor: true,
          progs: {
            A: [['i', 'bVI', 'bIII', 'bVII'], ['i', 'iv', 'bVI', 'v'], ['bVI', 'bIII', 'bVII', 'i']],
            B: [['bVI', 'bVII', 'i', 'i'], ['iv', 'bVI', 'bIII', 'bVII'], ['bVI', 'bIII', 'bVII', 'iv']],
            C: [['bVI', 'bVI', 'iv', 'iv']],
          },
        },
      ],
      drums: 'cine', bass: ['sub'], bassStyle: 'sub', bassLow: 31,
      chords: ['piano'], pad: ['strings'], melody: ['piano', 'strlead', 'piano', 'flute'], arp: 'harp',
      melT: 'cine', melDensity: 0.85, melRest: 0.15,
      rev: { decay: 3.8, wet: 1.1 }, fx: ['rev', 'impact'], duck: 0,
    },
    travel: {
      name: 'Travel / Summer', icon: '🌴', color: '#34d399',
      blurb: 'Sunny guitars, marimba & tropical groove',
      bpm: [98, 118], def: 106, swing: 0.5, tail: 2.6,
      keys: [0, 2, 4, 5, 7, 9],
      variants: [
        {
          mode: 'ionian', minor: false,
          progs: {
            A: [['I', 'V', 'vi', 'IV'], ['IV', 'V', 'I', 'vi'], ['I', 'IV', 'vi', 'V'], ['vi', 'IV', 'I', 'V'], ['Iadd9', 'V', 'vi7', 'IVmaj7']],
            B: [['IV', 'V', 'vi', 'I'], ['I', 'V', 'vi', 'IV'], ['vi', 'IV', 'I', 'V'], ['IVmaj7', 'V', 'iii7', 'vi7']],
            C: [['ii7', 'V', 'IV', 'IV'], ['IV', 'IV', 'vi', 'V']],
          },
        },
        {
          mode: 'mixolydian', minor: false,
          progs: {
            A: [['I', 'bVII', 'IV', 'I'], ['I', 'V', 'bVII', 'IV']],
            B: [['IV', 'bVII', 'I', 'I'], ['I', 'bVII', 'IV', 'IV']],
            C: [['IV', 'IV', 'bVII', 'bVII']],
          },
        },
      ],
      drums: 'tropical', bass: ['bass', 'synthbass'], bassStyle: 'tropical', bassLow: 33,
      chords: ['guitar', 'guitar', 'pluck'], pad: ['pad'], melody: ['marimba', 'whistle', 'kalimba', 'glock'], arp: 'marimba',
      melT: 'travel', melDensity: 0.85, melRest: 0.15,
      rev: { decay: 2.0, wet: 0.75 }, fx: ['rev'], duck: 0.3,
    },
    suspense: {
      name: 'Suspense / Tension', icon: '🕵️', color: '#ef4444',
      blurb: 'Dark pulses, ticking clocks, slow dread',
      bpm: [76, 104], def: 90, swing: 0.5, tail: 4.2,
      keys: [2, 4, 5, 7, 9, 0],
      variants: [
        {
          mode: 'aeolian', minor: true,
          progs: {
            A: [['i', 'i', 'bVI', 'bVI'], ['i', 'bII', 'i', 'bII'], ['i', 'iv', 'i', 'V'], ['i', 'bVI', 'bII', 'V']],
            B: [['i', 'bVI', 'iv', 'V'], ['bVI', 'bII', 'i', 'V'], ['i', 'bIII', 'bVI', 'V']],
            C: [['i', 'i', 'i', 'i'], ['bVI', 'bVI', 'bII', 'bII']],
          },
        },
        {
          mode: 'phrygian', minor: true,
          progs: {
            A: [['i', 'bII', 'i', 'i'], ['i', 'i', 'bII', 'bVII']],
            B: [['i', 'bII', 'bVII', 'i'], ['bVI', 'bII', 'i', 'i']],
            C: [['i', 'i', 'bII', 'bII']],
          },
        },
      ],
      drums: 'suspense', bass: ['pulse'], bassStyle: 'pulse', bassLow: 31,
      chords: ['darkpad'], pad: null, melody: ['piano', 'glock', 'piano'], arp: 'tick',
      melT: 'suspense', melDensity: 0.7, melRest: 0.3,
      rev: { decay: 4.0, wet: 1.1 }, fx: ['rev', 'impact'], duck: 0,
    },
    hiphop: {
      name: 'Hip-hop Beat', icon: '🎧', color: '#fb923c',
      blurb: 'Hard drums, 808 bass, moody keys',
      bpm: [78, 98], def: 88, swing: 0.54, tail: 2.6,
      keys: [0, 1, 2, 3, 5, 7, 8, 10],
      variants: [
        {
          mode: 'aeolian', minor: true, final: 'i7',
          progs: {
            A: [['i', 'bVI', 'bIII', 'bVII'], ['i7', 'iv7', 'bVImaj7', 'V7'], ['i9', 'i9', 'iv9', 'iv9'], ['i7', 'bVImaj7', 'bVII', 'i7'], ['bVImaj7', 'v7', 'i7', 'i7']],
            B: [['i7', 'iv7', 'bVImaj7', 'V7'], ['bVImaj7', 'bVII', 'i7', 'i7'], ['i', 'bVI', 'bIII', 'bVII']],
            C: [['iv7', 'iv7', 'bVImaj7', 'V7']],
          },
        },
        {
          mode: 'dorian', minor: true, final: 'i9',
          progs: {
            A: [['i9', 'IV9', 'i9', 'IV9'], ['i7', 'i7', 'iv9', 'v7']],
            B: [['bIIImaj7', 'IV9', 'i9', 'i9'], ['i9', 'IV9', 'bVIImaj7', 'bVIImaj7']],
            C: [['iv9', 'iv9', 'v7', 'v7']],
          },
        },
      ],
      drums: 'hiphop', bass: ['b808'], bassStyle: '808', bassLow: 29,
      chords: ['rhodes', 'piano', 'rhodes'], pad: null, melody: ['glock', 'piano', 'flute', 'vibes'], arp: null,
      melT: 'hiphop', melDensity: 0.75, melRest: 0.3,
      rev: { decay: 2.2, wet: 0.7 }, fx: [], duck: 0,
    },
    corporate: {
      name: 'Corporate / Inspiring', icon: '💼', color: '#38bdf8',
      blurb: 'Clean, positive, motivational',
      bpm: [98, 122], def: 110, swing: 0.5, tail: 3.0,
      keys: [0, 2, 4, 5, 7, 9],
      variants: [{
        mode: 'ionian', minor: false,
        progs: {
          A: [['I', 'V', 'vi', 'IV'], ['I', 'IV', 'vi', 'V'], ['Iadd9', 'Vsus4', 'vi7', 'IVadd9'], ['vi', 'IV', 'I', 'V'], ['I', 'iii', 'vi', 'IV']],
          B: [['IV', 'V', 'vi', 'I'], ['I', 'V', 'vi', 'IV'], ['IV', 'I', 'V', 'vi'], ['IVadd9', 'V', 'vi7', 'Iadd9']],
          C: [['ii', 'IV', 'I', 'V'], ['IV', 'IV', 'vi', 'V']],
        },
      }],
      drums: 'corporate', bass: ['bass', 'synthbass'], bassStyle: 'corp', bassLow: 33,
      chords: ['piano'], pad: ['pad'], melody: ['glock', 'piano', 'pluck', 'marimba'], arp: 'mguitar',
      melT: 'corp', melDensity: 0.75, melRest: 0.1,
      rev: { decay: 2.4, wet: 0.8 }, fx: ['rev'], duck: 0.2,
    },

    launch: {
      name: 'Launch / Trailer', icon: '🚀', color: '#e11d48',
      blurb: 'Hype build-ups, big drops, hard hits',
      bpm: [118, 140], def: 128, swing: 0.5, tail: 2.6, gap: true, stinger: true,
      keys: [0, 2, 4, 5, 7, 9, 10],
      variants: [
        {
          mode: 'aeolian', minor: true, final: 'i',
          progs: {
            A: [['i', 'bVI', 'bIII', 'bVII'], ['i', 'bVII', 'bVI', 'bVII'], ['bVI', 'bVII', 'i', 'i'], ['i', 'iv', 'bVI', 'bVII']],
            B: [['bVI', 'bVII', 'i', 'i'], ['i', 'bVI', 'bIII', 'bVII'], ['bVI', 'bIII', 'bVII', 'i'], ['iv', 'bVI', 'bVII', 'bVII']],
            C: [['bVI', 'bVI', 'bVII', 'bVII'], ['iv', 'iv', 'bVI', 'bVII']],
          },
        },
        {
          mode: 'ionian', minor: false, final: 'I',
          progs: {
            A: [['vi', 'IV', 'I', 'V'], ['I', 'V', 'vi', 'IV'], ['IV', 'V', 'vi', 'vi']],
            B: [['IV', 'V', 'vi', 'I'], ['vi', 'IV', 'I', 'V'], ['IV', 'I', 'V', 'vi']],
            C: [['IV', 'IV', 'V', 'V']],
          },
        },
      ],
      drums: 'launch', bass: ['synthbass'], bassStyle: 'launch', bassLow: 33,
      chords: ['supersaw'], pad: ['strings'], melody: ['pluck', 'lead', 'glock', 'strlead'], arp: 'synth',
      melT: 'launch', melDensity: 0.85, melRest: 0.15,
      rev: { decay: 2.6, wet: 0.85 }, fx: ['rev', 'impact', 'riser'], duck: 0.55,
    },
  };

  // used when a style has no variant in the requested scale (e.g. major for a minor-only mood)
  const GENERIC = MG.GENERIC_VARIANTS = {
    major: { mode: 'ionian', minor: false, progs: POP_MAJOR },
    minor: {
      mode: 'aeolian', minor: true,
      progs: {
        A: [['i', 'bVI', 'bIII', 'bVII'], ['i', 'iv', 'bVI', 'bVII'], ['i', 'bVII', 'bVI', 'bVII']],
        B: [['bVI', 'bVII', 'i', 'i'], ['iv', 'bVI', 'bIII', 'bVII'], ['bVI', 'bIII', 'bVII', 'i']],
        C: [['bVI', 'bVI', 'bVII', 'bVII']],
      },
    },
  };

  // ---------------------------------------------------------------- church modes (Scale menu)
  Object.assign(GENERIC, {
    dorian: {
      mode: 'dorian', minor: true, final: 'i9',
      progs: {
        A: [['i7', 'IV7', 'i7', 'IV7'], ['i9', 'bVIImaj7', 'IV9', 'i9'], ['i7', 'bIIImaj7', 'IV7', 'v7']],
        B: [['bIIImaj7', 'IV9', 'i9', 'i9'], ['ii7', 'bIIImaj7', 'IV7', 'i7'], ['i9', 'IV9', 'bVIImaj7', 'bVIImaj7']],
        C: [['bVIImaj7', 'bVIImaj7', 'IV7', 'IV7']],
      },
    },
    mixolydian: {
      mode: 'mixolydian', minor: false, final: 'I',
      progs: {
        A: [['I', 'bVII', 'IV', 'I'], ['I', 'v', 'bVII', 'IV'], ['I', 'bVII', 'I', 'IV']],
        B: [['IV', 'bVII', 'I', 'I'], ['bVII', 'IV', 'I', 'v'], ['I', 'IV', 'bVII', 'IV']],
        C: [['IV', 'IV', 'bVII', 'bVII']],
      },
    },
    lydian: {
      mode: 'lydian', minor: false, final: 'Imaj7',
      progs: {
        A: [['Imaj7', 'II', 'Imaj7', 'II'], ['I', 'II', 'vi', 'V'], ['Imaj7', 'II', 'iii7', 'vi7']],
        B: [['II', 'V', 'Imaj7', 'vi7'], ['vi7', 'II', 'Imaj7', 'Imaj7'], ['IVmaj7', 'II', 'V', 'I']],
        C: [['II', 'II', 'V', 'V']],
      },
    },
    phrygian: {
      mode: 'phrygian', minor: true, final: 'i',
      progs: {
        A: [['i', 'bII', 'bIII', 'bII'], ['i', 'bII', 'iv', 'i'], ['i', 'bVI', 'bII', 'i']],
        B: [['bVI', 'bII', 'i', 'i'], ['iv', 'bII', 'i', 'i'], ['bII', 'bIII', 'bII', 'i']],
        C: [['bII', 'bII', 'i', 'i']],
      },
    },
  });

  const MAJ7 = {
    mode: 'ionian', minor: false, final: 'Imaj9',
    progs: {
      A: [['Imaj7', 'IVmaj7', 'Imaj7', 'IVmaj7'], ['Imaj7', 'vi7', 'ii7', 'IVmaj7'], ['IVmaj7', 'iii7', 'vi7', 'Imaj7'], ['Imaj9', 'iii7', 'IVmaj7', 'V']],
      B: [['IVmaj7', 'V', 'iii7', 'vi7'], ['ii7', 'V', 'Imaj7', 'vi7'], ['IVmaj9', 'Imaj7', 'ii7', 'V']],
      C: [['IVmaj7', 'IVmaj7', 'ii7', 'ii7']],
    },
  };
  const MINOR7 = {
    mode: 'aeolian', minor: true, final: 'i9',
    progs: {
      A: [['i7', 'bVImaj7', 'bIIImaj7', 'bVII'], ['i9', 'iv7', 'bVImaj7', 'v7'], ['i7', 'i7', 'bVImaj7', 'bVII'], ['iv9', 'v7', 'i9', 'i9']],
      B: [['bVImaj7', 'bVII', 'i7', 'i7'], ['bVImaj7', 'bIIImaj7', 'bVII', 'iv7'], ['i9', 'bVImaj7', 'iv9', 'v7']],
      C: [['bVImaj7', 'bVImaj7', 'iv9', 'iv9']],
    },
  };
  const POP = { mode: 'ionian', minor: false, progs: POP_MAJOR };
  const HEROIC = {
    mode: 'ionian', minor: false, final: 'I',
    progs: {
      A: [['I', 'V', 'vi', 'IV'], ['I', 'IV', 'I', 'V'], ['vi', 'IV', 'I', 'V'], ['I', 'bVII', 'IV', 'I']],
      B: [['IV', 'V', 'I', 'vi'], ['I', 'V', 'IV', 'IV'], ['vi', 'IV', 'I', 'V'], ['IV', 'I', 'V', 'V']],
      C: [['vi', 'vi', 'IV', 'V']],
    },
  };

  // ---------------------------------------------------------------- flavours
  // Each mood has several very different sub-styles. A flavour overrides the mood's settings
  // (drum kit, groove, bass line, instruments, tempo...). Flavour 0 is the mood itself.
  const F = (fname, o) => Object.assign({ fname }, o);
  const S = MG.STYLES;

  Object.assign(S.launch, { fname: 'Festival drop', energy: 8 });
  S.launch.flavors = [
    {},
    F('Trailer hybrid', { bpm: [88, 104], def: 96, drums: 'halftime', bass: ['synthbass'], bassStyle: 'launch', chords: ['strings'], pad: ['darkpad'], melody: ['horn', 'strlead'], arp: 'ostinato', melT: 'epic', duck: 0, rev: { decay: 3.4, wet: 1.0 } }),
    F('Electro house', { bpm: [122, 128], def: 125, drums: 'house', bass: ['synthbass'], bassStyle: 'house', chords: ['supersaw'], pad: null, melody: ['lead', 'pluck'], arp: 'synth', duck: 0.5 }),
    F('Hype trap', { bpm: [70, 80], def: 75, drums: 'trap', bass: ['b808'], bassStyle: '808', chords: ['supersaw'], pad: ['darkpad'], melody: ['glock', 'pluck', 'bell'], arp: null, melT: 'hiphop', duck: 0, gap: true }),
    F('Rock anthem', { bpm: [124, 140], def: 132, drums: 'indie', bass: ['bass'], bassStyle: 'roots8', chords: ['guitar'], pad: ['strings'], melody: ['horn', 'lead'], arp: null, melT: 'pop', duck: 0 }),
  ];

  Object.assign(S.upbeat, { fname: 'Feel-good pop', energy: 7 });
  S.upbeat.flavors = [
    {},
    F('Tropical house', { bpm: [100, 112], def: 106, drums: 'house', bass: ['synthbass', 'bass'], bassStyle: 'house', chords: ['pluck'], chordStyle: 'offbeat', pad: ['pad'], melody: ['marimba', 'kalimba', 'whistle'], arp: null, melT: 'travel', duck: 0.45 }),
    F('Stomp & clap', { bpm: [96, 112], def: 104, drums: 'stomp', bass: ['upright', 'bass'], bassStyle: 'pop', chords: ['guitar'], pad: null, melody: ['whistle', 'glock', 'kalimba'], arp: null, duck: 0 }),
    F('Funky', { bpm: [100, 116], def: 108, swing: 0.53, drums: 'funk', bass: ['bass'], bassStyle: 'funk', chords: ['rhodes'], chordStyle: 'stabs', pad: null, melody: ['horn', 'vibes', 'flute'], arp: null, duck: 0, variants: [POP, GENERIC.mixolydian, GENERIC.dorian] }),
    F('Indie pop', { bpm: [112, 128], def: 120, drums: 'indie', bass: ['bass'], bassStyle: 'roots8', chords: ['guitar'], pad: ['pad'], melody: ['glock', 'piano', 'whistle'], arp: 'synth', duck: 0 }),
  ];

  Object.assign(S.chill, { fname: 'Lo-fi hip-hop', energy: 5 });
  S.chill.flavors = [
    {},
    F('Jazzy lo-fi', { drums: 'boombap', bass: ['upright'], bassStyle: 'walk', chords: ['piano'], chordStyle: 'lazy', melody: ['vibes', 'flute'], swing: 0.62 }),
    F('Smooth R&B', { bpm: [64, 76], def: 70, lofi: false, vinyl: false, drums: 'halftime', bass: ['sub', 'bass'], bassStyle: 'lofi', chords: ['ep', 'rhodes'], melody: ['guitar', 'flute', 'vibes'], swing: 0.55, duck: 0, variants: [MINOR7, MAJ7] }),
    F('Ambient chill', { bpm: [70, 90], def: 80, lofi: false, vinyl: false, drums: 'minimal', bass: ['sub'], bassStyle: 'drone', chords: ['pad'], melody: ['kalimba', 'piano', 'vibes'], arp: 'harp', arpInst: 'kalimba', melDensity: 0.5, duck: 0 }),
    F('Chillhop guitar', { drums: 'boombap', bass: ['bass', 'upright'], bassStyle: 'lofi', chords: ['guitar'], melody: ['rhodes', 'flute', 'kalimba'] }),
  ];

  Object.assign(S.epic, { fname: 'Orchestral adventure', energy: 7 });
  S.epic.flavors = [
    {},
    F('Heroic march', { bpm: [100, 120], def: 110, variants: [HEROIC], melody: ['horn', 'horn', 'strlead'], arp: 'ostinato' }),
    F('Hybrid trailer', { bpm: [84, 100], def: 92, drums: 'halftime', bass: ['synthbass'], bassStyle: 'launch', chords: ['strings'], pad: ['darkpad'], melody: ['strlead', 'horn'], fx: ['rev', 'impact', 'riser'] }),
    F('Celtic journey', { bpm: [92, 112], def: 100, variants: [GENERIC.mixolydian, GENERIC.dorian], drums: 'epic', chords: ['guitar'], pad: ['strings'], melody: ['flute', 'whistle'], arp: 'harp', melT: 'travel' }),
  ];

  Object.assign(S.cinematic, { fname: 'Piano & strings', energy: 5 });
  S.cinematic.flavors = [
    {},
    F('Ambient piano', { bpm: [60, 76], def: 68, drums: 'none', bass: ['sub'], bassStyle: 'drone', chords: ['pad'], pad: null, melody: ['piano'], arp: 'harp', arpInst: 'piano', fx: ['rev'] }),
    F('Uplifting build', { bpm: [76, 92], def: 84, chords: ['piano'], chordStyle: 'pulse', pad: ['strings'], melody: ['strlead', 'horn'], arp: null, variants: [HEROIC, S.cinematic.variants[0]] }),
    F('Sad guitar', { bpm: [64, 80], def: 72, drums: 'none', bass: ['upright'], bassStyle: 'sub', chords: ['guitar'], pad: ['strings'], melody: ['piano', 'flute'], arp: null, variants: [S.cinematic.variants[1], GENERIC.dorian] }),
  ];

  Object.assign(S.travel, { fname: 'Tropical', energy: 7 });
  S.travel.flavors = [
    {},
    F('Afro summer', { bpm: [98, 110], def: 104, drums: 'afro', bass: ['synthbass', 'bass'], bassStyle: 'afro', chords: ['rhodes', 'pluck'], chordStyle: 'offbeat', melody: ['kalimba', 'marimba', 'whistle'], arp: null, duck: 0.25 }),
    F('Road-trip indie', { bpm: [112, 128], def: 120, drums: 'indie', bass: ['bass'], bassStyle: 'roots8', chords: ['guitar'], melody: ['whistle', 'glock'], arp: 'mguitar', duck: 0 }),
    F('Sunset house', { bpm: [112, 122], def: 118, drums: 'house', bass: ['synthbass'], bassStyle: 'house', chords: ['rhodes'], chordStyle: 'offbeat', pad: ['pad'], melody: ['flute', 'pluck', 'marimba'], arp: null, duck: 0.45, variants: [MAJ7, S.travel.variants[0]] }),
  ];

  Object.assign(S.suspense, { fname: 'Dark pulse', energy: 6 });
  S.suspense.flavors = [
    {},
    F('Investigation', { drums: 'minimal', melody: ['piano', 'vibes'], arp: 'tick', melDensity: 0.55 }),
    F('Chase', { bpm: [84, 98], def: 92, drums: 'halftime', bass: ['synthbass'], bassStyle: 'pulse', chords: ['darkpad'], melody: ['strlead', 'piano'], arp: 'ostinato', fx: ['rev', 'impact', 'riser'] }),
    F('Horror drone', { bpm: [60, 80], def: 70, drums: 'none', bass: ['sub'], bassStyle: 'drone', chords: ['darkpad'], melody: ['glock', 'piano'], arp: 'tick', melDensity: 0.45, melRest: 0.5 }),
  ];

  Object.assign(S.hiphop, { fname: 'Modern beat', energy: 7 });
  S.hiphop.flavors = [
    {},
    F('Boom bap', { bpm: [86, 96], def: 90, drums: 'boombap', vinyl: true, chords: ['piano', 'rhodes'], melody: ['flute', 'vibes', 'horn'] }),
    F('Trap', { bpm: [68, 80], def: 72, drums: 'trap', chords: ['darkpad', 'rhodes'], melody: ['bell', 'glock', 'pluck'] }),
    F('Jazz rap', { bpm: [84, 94], def: 88, drums: 'boombap', vinyl: true, bass: ['upright'], bassStyle: 'walk', chords: ['piano'], chordStyle: 'lazy', melody: ['vibes', 'flute'], swing: 0.6, variants: [MINOR7, GENERIC.dorian] }),
  ];

  Object.assign(S.corporate, { fname: 'Inspiring piano', energy: 6 });
  S.corporate.flavors = [
    {},
    F('Clean tech', { bpm: [100, 118], def: 110, drums: 'minimal', chords: ['pluck'], chordStyle: 'arp', pad: ['pad'], melody: ['glock', 'marimba'], arp: null }),
    F('Happy acoustic', { bpm: [100, 116], def: 108, drums: 'stomp', bass: ['upright', 'bass'], bassStyle: 'pop', chords: ['guitar'], pad: null, melody: ['glock', 'whistle', 'kalimba'], arp: null }),
    F('Motivational build', { bpm: [110, 124], def: 116, drums: 'indie', chords: ['piano'], chordStyle: 'pulse', pad: ['strings'], melody: ['strlead', 'piano'], arp: null, variants: [HEROIC] }),
  ];

  // ---------------------------------------------------------------- video types
  Object.assign(S, {
    talking: {
      name: 'Talking Head / Podcast', icon: '🎙️', color: '#2dd4bf', group: 'video',
      blurb: 'Low-key beds that sit under a voice', fname: 'Soft keys bed', energy: 4,
      bpm: [84, 102], def: 92, swing: 0.5, tail: 2.6,
      keys: [0, 2, 5, 7, 9, 10],
      variants: [MAJ7, GENERIC.dorian, POP],
      drums: 'minimal', bass: ['bass', 'sub'], bassStyle: 'pop', bassLow: 33,
      chords: ['rhodes'], chordStyle: 'lazy', pad: ['pad'], melody: ['vibes', 'kalimba', 'glock'], arp: null,
      melT: 'chill', melDensity: 0.45, melRest: 0.6, partGain: { melody: 0.7 },
      rev: { decay: 2.2, wet: 0.8 }, fx: [], duck: 0,
      flavors: [
        {},
        F('Lo-fi bed', { bpm: [72, 88], def: 80, drums: 'boombap', lofi: true, vinyl: true, chords: ['piano'], melody: ['flute', 'vibes'], swing: 0.58 }),
        F('Light corporate', { bpm: [96, 112], def: 104, drums: 'corporate', chords: ['piano'], chordStyle: 'pulse', melody: ['glock', 'marimba'], variants: [POP] }),
        F('Ambient pad', { bpm: [70, 90], def: 80, drums: 'none', bass: ['sub'], bassStyle: 'drone', chords: ['pad'], melody: ['piano'], arp: 'harp', arpInst: 'kalimba', melDensity: 0.35 }),
      ],
    },
    realestate: {
      name: 'Real Estate / Luxury', icon: '🏡', color: '#d4a373', group: 'video',
      blurb: 'Elegant, airy, expensive-feeling', fname: 'Luxury deep house', energy: 6,
      bpm: [110, 122], def: 118, swing: 0.5, tail: 2.8,
      keys: [0, 2, 3, 5, 7, 8, 10],
      variants: [MAJ7, MINOR7],
      drums: 'house', bass: ['synthbass'], bassStyle: 'house', bassLow: 33,
      chords: ['rhodes'], chordStyle: 'offbeat', pad: ['pad'], melody: ['piano', 'pluck', 'vibes'], arp: null,
      melT: 'chill', melDensity: 0.6, melRest: 0.35,
      rev: { decay: 2.6, wet: 0.9 }, fx: ['rev'], duck: 0.4,
      flavors: [
        {},
        F('Elegant piano', { bpm: [80, 96], def: 88, drums: 'minimal', bass: ['sub'], bassStyle: 'sub', chords: ['piano'], chordStyle: 'arp', pad: ['strings'], melody: ['piano', 'vibes'], duck: 0, variants: [MAJ7, GENERIC.lydian] }),
        F('Modern chill pop', { bpm: [94, 108], def: 100, drums: 'pop', bass: ['bass'], bassStyle: 'pop', chords: ['pluck'], chordStyle: 'offbeat', melody: ['kalimba', 'marimba'], duck: 0.35, variants: [POP, MAJ7] }),
        F('Golden hour', { bpm: [100, 112], def: 106, drums: 'afro', bass: ['bass'], bassStyle: 'afro', chords: ['guitar'], melody: ['flute', 'vibes'], duck: 0 }),
      ],
    },
    wedding: {
      name: 'Wedding / Love', icon: '💍', color: '#f9a8d4', group: 'video',
      blurb: 'Romantic piano, strings & harp', fname: 'Romantic piano & strings', energy: 4,
      bpm: [62, 78], def: 70, swing: 0.5, tail: 4,
      keys: [0, 2, 4, 5, 7, 9, 10],
      variants: [S.cinematic.variants[0], MAJ7],
      drums: 'none', bass: ['sub'], bassStyle: 'sub', bassLow: 31,
      chords: ['piano'], chordStyle: 'ballad', pad: ['strings'], melody: ['strlead', 'piano'], arp: 'harp',
      melT: 'cine', melDensity: 0.85, melRest: 0.15,
      rev: { decay: 3.6, wet: 1.05 }, fx: ['rev'], duck: 0,
      flavors: [
        {},
        F('Acoustic love song', { bpm: [76, 92], def: 84, drums: 'minimal', bass: ['upright'], bassStyle: 'pop', chords: ['guitar'], pad: null, melody: ['piano', 'glock', 'flute'], arp: null, melT: 'chill' }),
        F('Highlight film', { bpm: [80, 96], def: 88, drums: 'cine', chords: ['piano'], chordStyle: 'pulse', melody: ['strlead', 'horn'], arp: null, fx: ['rev', 'impact'], variants: [HEROIC, POP] }),
        F('First dance', { bpm: [64, 74], def: 68, swing: 0.6, drums: 'minimal', bass: ['upright'], bassStyle: 'walk', chords: ['rhodes'], chordStyle: 'lazy', pad: null, melody: ['vibes', 'piano'], arp: null, variants: [MAJ7] }),
      ],
    },
    fitness: {
      name: 'Fitness / Sports', icon: '💪', color: '#84cc16', group: 'video',
      blurb: 'Pumping workouts, sport highlights', fname: 'Workout EDM', energy: 9,
      bpm: [124, 132], def: 128, swing: 0.5, tail: 2.4, gap: true, stinger: true,
      keys: [0, 2, 5, 7, 9, 10],
      variants: [S.launch.variants[0], S.launch.variants[1]],
      drums: 'launch', bass: ['synthbass'], bassStyle: 'launch', bassLow: 33,
      chords: ['supersaw'], pad: null, melody: ['pluck', 'lead'], arp: 'synth',
      melT: 'launch', melDensity: 0.85, melRest: 0.1,
      rev: { decay: 2.2, wet: 0.75 }, fx: ['rev', 'impact', 'riser'], duck: 0.55,
      flavors: [
        {},
        F('Gym trap', { bpm: [70, 80], def: 75, drums: 'trap', bass: ['b808'], bassStyle: '808', chords: ['darkpad'], melody: ['lead', 'pluck', 'bell'], arp: null, melT: 'hiphop', duck: 0, gap: false }),
        F('Stadium stomp', { bpm: [116, 132], def: 124, drums: 'stomp', bass: ['bass'], bassStyle: 'roots8', chords: ['guitar'], pad: ['strings'], melody: ['horn', 'lead'], arp: null, melT: 'pop', duck: 0, gap: false }),
        F('Drum & bass', { bpm: [164, 174], def: 172, drums: 'dnb', bass: ['synthbass'], bassStyle: 'sub', chords: ['pad'], melody: ['pluck', 'lead'], arp: 'synth', duck: 0.35, gap: false }),
      ],
    },
    tech: {
      name: 'Tech / Product', icon: '📱', color: '#06b6d4', group: 'video',
      blurb: 'Clean, modern, app & gadget vibes', fname: 'Minimal tech', energy: 6,
      bpm: [104, 118], def: 112, swing: 0.5, tail: 2.4,
      keys: [0, 2, 4, 5, 7, 9],
      variants: [POP, MAJ7, GENERIC.lydian],
      drums: 'minimal', bass: ['synthbass'], bassStyle: 'house', bassLow: 33,
      chords: ['pluck'], chordStyle: 'arp', pad: ['pad'], melody: ['glock', 'marimba', 'bell'], arp: null,
      melT: 'corp', melDensity: 0.7, melRest: 0.25,
      rev: { decay: 2.0, wet: 0.75 }, fx: ['rev'], duck: 0.3,
      flavors: [
        {},
        F('Future bass', { bpm: [70, 80], def: 75, drums: 'halftime', bassStyle: 'launch', chords: ['supersaw'], pad: null, melody: ['pluck', 'lead'], duck: 0.5 }),
        F('Product reveal house', { bpm: [118, 124], def: 122, drums: 'house', chords: ['rhodes'], chordStyle: 'stabs', melody: ['pluck'], arp: 'synth', duck: 0.45 }),
        F('Clean corporate', { bpm: [100, 116], def: 108, drums: 'corporate', bass: ['bass'], bassStyle: 'corp', chords: ['piano'], chordStyle: 'pulse', melody: ['glock', 'marimba'], arp: 'synth' }),
      ],
    },
    food: {
      name: 'Food / Cooking', icon: '🍳', color: '#facc15', group: 'video',
      blurb: 'Playful, tasty grooves', fname: 'Jazzy kitchen', energy: 6,
      bpm: [100, 120], def: 110, swing: 0.58, tail: 2.4,
      keys: [0, 2, 5, 7, 9, 10],
      variants: [MAJ7, POP],
      drums: 'funk', bass: ['upright'], bassStyle: 'walk', bassLow: 33,
      chords: ['piano'], chordStyle: 'stabs', pad: null, melody: ['vibes', 'flute', 'whistle'], arp: null,
      melT: 'pop', melDensity: 0.8, melRest: 0.2,
      rev: { decay: 1.8, wet: 0.7 }, fx: [], duck: 0,
      flavors: [
        {},
        F('Funky', { swing: 0.53, bass: ['bass'], bassStyle: 'funk', chords: ['rhodes'], melody: ['horn', 'whistle'], variants: [GENERIC.mixolydian, GENERIC.dorian] }),
        F('Happy acoustic', { bpm: [104, 118], def: 110, swing: 0.5, drums: 'stomp', bass: ['upright', 'bass'], bassStyle: 'pop', chords: ['guitar'], melody: ['whistle', 'glock', 'kalimba'], variants: [POP] }),
        F('Latin groove', { bpm: [96, 110], def: 102, swing: 0.5, drums: 'afro', bass: ['bass'], bassStyle: 'afro', chords: ['guitar'], melody: ['marimba', 'flute'] }),
      ],
    },
    fashion: {
      name: 'Fashion / Beauty', icon: '👗', color: '#d946ef', group: 'video',
      blurb: 'Chic house & runway grooves', fname: 'Runway house', energy: 7,
      bpm: [118, 124], def: 122, swing: 0.5, tail: 2.4,
      keys: [0, 2, 3, 5, 7, 8, 10],
      variants: [MINOR7, GENERIC.dorian],
      drums: 'house', bass: ['synthbass'], bassStyle: 'house', bassLow: 33,
      chords: ['rhodes'], chordStyle: 'offbeat', pad: ['pad'], melody: ['pluck', 'vibes', 'bell'], arp: null,
      melT: 'chill', melDensity: 0.6, melRest: 0.3,
      rev: { decay: 2.4, wet: 0.85 }, fx: ['rev'], duck: 0.45,
      flavors: [
        {},
        F('Glam pop', { bpm: [108, 122], def: 116, drums: 'pop', chords: ['supersaw'], chordStyle: null, melody: ['lead', 'glock'], arp: 'synth', variants: [POP, S.launch.variants[0]] }),
        F('Moody R&B', { bpm: [64, 76], def: 70, drums: 'halftime', bass: ['sub'], bassStyle: 'lofi', chords: ['ep'], chordStyle: 'lazy', pad: null, melody: ['guitar', 'flute'], duck: 0 }),
        F('Minimal runway', { bpm: [118, 126], def: 122, drums: 'minimal', bass: ['pulse'], bassStyle: 'pulse', chords: ['darkpad'], pad: null, melody: ['piano', 'bell'], duck: 0, variants: [S.suspense.variants[0], GENERIC.phrygian] }),
      ],
    },
    gaming: {
      name: 'Gaming / Esports', icon: '🎮', color: '#8b5cf6', group: 'video',
      blurb: 'High-energy electronic for gameplay', fname: 'Arcade electro', energy: 8,
      bpm: [126, 140], def: 132, swing: 0.5, tail: 2.2,
      keys: [0, 2, 4, 5, 7, 9, 10],
      variants: [S.launch.variants[0], POP],
      drums: 'house', bass: ['synthbass'], bassStyle: 'roots8', bassLow: 33,
      chords: ['pluck'], chordStyle: 'stabs', pad: ['pad'], melody: ['lead', 'pluck'], arp: 'synth',
      melT: 'launch', melDensity: 0.9, melRest: 0.1,
      rev: { decay: 2.0, wet: 0.7 }, fx: ['rev', 'riser'], duck: 0.4,
      flavors: [
        {},
        F('Drum & bass', { bpm: [164, 174], def: 172, drums: 'dnb', bassStyle: 'sub', chords: ['pad'], chordStyle: null, duck: 0.3 }),
        F('Dark trap', { bpm: [68, 78], def: 72, drums: 'trap', bass: ['b808'], bassStyle: '808', chords: ['darkpad'], chordStyle: null, pad: null, melody: ['bell', 'glock'], arp: null, melT: 'hiphop', duck: 0, variants: [S.suspense.variants[0], GENERIC.phrygian] }),
        F('Boss battle', { bpm: [96, 112], def: 104, drums: 'halftime', bassStyle: 'launch', chords: ['strings'], chordStyle: null, pad: ['darkpad'], melody: ['horn', 'strlead'], arp: 'ostinato', fx: ['rev', 'impact', 'riser'], duck: 0, variants: [S.epic.variants[0]] }),
      ],
    },
    docu: {
      name: 'Documentary / Nature', icon: '🌿', color: '#4ade80', group: 'video',
      blurb: 'Curious, spacious, thoughtful', fname: 'Curious marimba', energy: 5,
      bpm: [90, 110], def: 100, swing: 0.5, tail: 3.2,
      keys: [0, 2, 4, 5, 7, 9],
      variants: [POP, GENERIC.lydian, GENERIC.dorian],
      drums: 'minimal', bass: ['upright', 'sub'], bassStyle: 'pop', bassLow: 33,
      chords: ['pad'], pad: null, melody: ['piano', 'vibes', 'flute'], arp: 'marimba',
      melT: 'chill', melDensity: 0.55, melRest: 0.45,
      rev: { decay: 3.0, wet: 0.95 }, fx: ['rev'], duck: 0,
      flavors: [
        {},
        F('Ambient piano', { bpm: [62, 78], def: 70, drums: 'none', bass: ['sub'], bassStyle: 'drone', chords: ['pad'], melody: ['piano'], arp: 'harp', arpInst: 'piano' }),
        F('Wonder (orchestral)', { bpm: [72, 90], def: 80, drums: 'cine', bass: ['sub'], bassStyle: 'sub', chords: ['strings'], melody: ['flute', 'horn'], arp: 'harp', melT: 'cine', variants: [S.cinematic.variants[0], GENERIC.lydian] }),
        F('Pulse', { bpm: [96, 116], def: 106, drums: 'minimal', bass: ['pulse'], bassStyle: 'pulse', chords: ['piano'], chordStyle: 'pulse', melody: ['strlead', 'piano'], arp: null, variants: [S.cinematic.variants[1], POP] }),
      ],
    },
    kids: {
      name: 'Kids / Funny', icon: '🧸', color: '#fb923c', group: 'video',
      blurb: 'Bouncy, silly & playful', fname: 'Bouncy marimba', energy: 7,
      bpm: [110, 130], def: 120, swing: 0.5, tail: 2.2,
      keys: [0, 2, 5, 7, 9],
      variants: [POP],
      drums: 'pop', bass: ['upright'], bassStyle: 'oompah', bassLow: 33,
      chords: ['piano'], chordStyle: 'offbeat', pad: null, melody: ['marimba', 'glock', 'whistle'], arp: null,
      melT: 'pop', melDensity: 0.95, melRest: 0.05,
      rev: { decay: 1.6, wet: 0.6 }, fx: [], duck: 0,
      flavors: [
        {},
        F('Silly swing', { swing: 0.62, drums: 'funk', bassStyle: 'walk', chords: ['piano'], chordStyle: 'stabs', melody: ['whistle', 'flute', 'vibes'], variants: [POP, GENERIC.mixolydian] }),
        F('Happy ukulele', { drums: 'stomp', bass: ['bass'], bassStyle: 'pop', chords: ['guitar'], melody: ['kalimba', 'glock'] }),
        F('Toy box', { bpm: [96, 112], def: 104, drums: 'minimal', chords: ['pluck'], chordStyle: 'arp', melody: ['glock', 'kalimba', 'bell'], arp: 'marimba' }),
      ],
    },
    afro: {
      name: 'Afrobeats', icon: '🌍', color: '#f97316', group: 'mood',
      blurb: 'Bouncy afro grooves & shakers', fname: 'Afrobeats', energy: 7,
      bpm: [98, 112], def: 104, swing: 0.52, tail: 2.4,
      keys: [0, 2, 3, 5, 7, 8, 10],
      variants: [MINOR7, POP, GENERIC.dorian],
      drums: 'afro', bass: ['synthbass', 'bass'], bassStyle: 'afro', bassLow: 33,
      chords: ['rhodes', 'piano'], chordStyle: 'offbeat', pad: ['pad'], melody: ['kalimba', 'marimba', 'pluck', 'flute'], arp: null,
      melT: 'travel', melDensity: 0.8, melRest: 0.2,
      rev: { decay: 2.0, wet: 0.7 }, fx: ['rev'], duck: 0.25,
      flavors: [
        {},
        F('Piano groove (amapiano feel)', { bpm: [108, 114], def: 112, drums: 'house', bass: ['b808'], bassStyle: 'afro', chords: ['rhodes', 'piano'], chordStyle: 'lazy', melody: ['piano', 'flute'], duck: 0 }),
        F('Highlife guitar', { drums: 'afro', bass: ['bass'], chords: ['rhodes'], chordStyle: 'offbeat', melody: ['flute', 'whistle'], arp: 'mguitar', variants: [POP, GENERIC.mixolydian] }),
        F('Dancehall', { bpm: [92, 102], def: 96, drums: 'dembow', bass: ['synthbass'], bassStyle: 'afro', chords: ['pluck'], chordStyle: 'offbeat', melody: ['lead', 'marimba'], duck: 0.2 }),
      ],
    },
  });

  // every mood has at least its own flavour
  for (const k of Object.keys(S)) {
    if (!S[k].flavors) S[k].flavors = [{}];
    if (!S[k].group) S[k].group = 'mood';
    if (!S[k].fname) S[k].fname = S[k].name;
  }

  MG.STYLE_ORDER = ['launch', 'upbeat', 'chill', 'epic', 'cinematic', 'travel', 'suspense', 'hiphop', 'afro', 'corporate',
    'talking', 'tech', 'realestate', 'wedding', 'fitness', 'food', 'fashion', 'gaming', 'docu', 'kids'];

  /** The mood with one of its flavours applied. */
  MG.flavored = function (style, i) {
    const st = S[style];
    const n = st.flavors.length;
    i = Number.isInteger(i) ? ((i % n) + n) % n : 0;
    const f = Object.assign({}, st, st.flavors[i]);
    f.flavorIndex = i;
    return f;
  };

  MG.NAME_WORDS = {
    epic: [['Rising', 'Endless', 'Northern', 'Distant', 'Brave', 'Iron', 'Wild', 'Last'], ['Summit', 'Horizon', 'Frontier', 'Odyssey', 'Kingdom', 'Ascent', 'Voyage', 'Skies']],
    chill: [['Rainy', 'Sleepy', 'Late Night', 'Cozy', 'Soft', 'Hazy', 'Quiet', 'Lazy'], ['Window', 'Tapes', 'Afternoon', 'Coffee', 'Notebook', 'Clouds', 'Sunday', 'Streetlights']],
    upbeat: [['Sunny', 'Happy', 'Bright', 'Bouncy', 'Golden', 'Good', 'Fresh', 'Sweet'], ['Morning', 'Vibes', 'Day Out', 'Weekend', 'Smiles', 'Moments', 'Adventure', 'Days']],
    cinematic: [['Fading', 'Silent', 'Golden', 'Last', 'Distant', 'Gentle', 'Endless', 'Paper'], ['Memories', 'Light', 'Letters', 'Goodbye', 'Hope', 'Home', 'Dreams', 'Tides']],
    travel: [['Island', 'Coastal', 'Summer', 'Tropical', 'Wandering', 'Open', 'Salty', 'Sunset'], ['Roads', 'Breeze', 'Postcards', 'Escape', 'Getaway', 'Waves', 'Journey', 'Shores']],
    suspense: [['Hidden', 'Silent', 'Midnight', 'Cold', 'Shadow', 'Unseen', 'Broken', 'Dark'], ['Signals', 'Corridor', 'Witness', 'Protocol', 'Echoes', 'Trail', 'Hours', 'Files']],
    hiphop: [['Midnight', 'Concrete', 'City', 'Velvet', 'Smoke', 'Night', 'Late', 'Neon'], ['Drive', 'Blocks', 'Flow', 'Rooftop', 'Hustle', 'Lights', 'Cypher', 'Motion']],
    launch: [['Hyper', 'Zero', 'Next', 'Ignite', 'Bold', 'Power', 'Rocket', 'Neon'], ['Launch', 'Drop', 'Countdown', 'Liftoff', 'Reveal', 'Impact', 'Surge', 'Era']],
    talking: [['Quiet', 'Easy', 'Warm', 'Calm', 'Clear', 'Soft', 'Simple', 'Open'], ['Conversation', 'Thoughts', 'Notes', 'Studio', 'Talk', 'Story', 'Desk', 'Morning']],
    realestate: [['Golden', 'Marble', 'Open', 'Skyline', 'Villa', 'Sunlit', 'Grand', 'Modern'], ['Living', 'Estate', 'Terrace', 'View', 'Suite', 'Avenue', 'Residence', 'Light']],
    wedding: [['Forever', 'Always', 'Golden', 'Gentle', 'First', 'Sweet', 'Endless', 'Tender'], ['Vows', 'Dance', 'Promise', 'Love', 'Rings', 'Embrace', 'Moment', 'Hearts']],
    fitness: [['Max', 'Iron', 'Hard', 'Full', 'Beast', 'Fast', 'Turbo', 'Peak'], ['Reps', 'Power', 'Grind', 'Sprint', 'Mode', 'Pulse', 'Drive', 'Burn']],
    tech: [['Smart', 'Pixel', 'Clean', 'Next', 'Digital', 'Swift', 'Cloud', 'Neo'], ['Interface', 'Flow', 'Signal', 'Device', 'Launch', 'Logic', 'Grid', 'Wave']],
    food: [['Spicy', 'Sweet', 'Fresh', 'Sunday', 'Butter', 'Golden', 'Crispy', 'Lazy'], ['Kitchen', 'Brunch', 'Recipe', 'Pancakes', 'Market', 'Feast', 'Bites', 'Spoon']],
    fashion: [['Velvet', 'Silk', 'Chic', 'Midnight', 'Gold', 'Rose', 'Noir', 'Crystal'], ['Runway', 'Muse', 'Glam', 'Lights', 'Edition', 'Studio', 'Mirror', 'Icon']],
    gaming: [['Pixel', 'Hyper', 'Final', 'Turbo', 'Neon', 'Level', 'Power', 'Boss'], ['Rush', 'Quest', 'Arena', 'Combo', 'Respawn', 'Clutch', 'Up', 'Mode']],
    docu: [['Wild', 'Hidden', 'Deep', 'Ancient', 'Quiet', 'Green', 'Living', 'Far'], ['Planet', 'Forest', 'Rivers', 'Origins', 'Valley', 'Nature', 'World', 'Tides']],
    kids: [['Silly', 'Bouncy', 'Happy', 'Tiny', 'Giggly', 'Jolly', 'Wiggly', 'Sunny'], ['Bubbles', 'Balloons', 'Puppy', 'Party', 'Toys', 'Jellybeans', 'Hopscotch', 'Parade']],
    afro: [['Lagos', 'Sunny', 'Gold', 'Island', 'Sweet', 'Calm', 'Wave', 'Vibe'], ['Groove', 'Nights', 'Bounce', 'Rhythm', 'Steps', 'Heat', 'Love', 'Motion']],
    corporate: [['Bright', 'Bold', 'New', 'Clear', 'Forward', 'Smart', 'Big', 'Open'], ['Future', 'Ideas', 'Vision', 'Progress', 'Momentum', 'Growth', 'Steps', 'Horizons']],
  };
})();
