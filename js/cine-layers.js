/* Orchestral and cinematic music: its styles, and the layers that set them apart
   (pulses, synth and walking bass, drones, pads, choir, drum kits, stabs, clusters, runs).
   cine-compose.js writes the score and calls MG.CINE.layers() for these parts.
   Tags for browsing (genre, mood, instruments) are worked out from the finished score at the bottom. */
(function () {
  'use strict';
  const MG = window.MG;
  const { RNG, T } = MG;
  const mod12 = T.mod12;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, p) => a + (b - a) * p;

  /** Names for the Lead control. */
  const LEADS = {
    piano: 'Piano', rho: 'Electric piano', organ: 'Pipe organ', acc: 'Accordion',
    ag: 'Acoustic guitar', nyl: 'Nylon guitar', eg: 'Electric guitar', jg: 'Jazz guitar',
    solo: 'Solo violin', vln: 'Violins', vc: 'Cello', flute: 'Flute', oca: 'Ocarina', oboe: 'Oboe', clar: 'Clarinet', bsn: 'Bassoon', sax: 'Tenor sax', harm: 'Harmonica', horn: 'French horn', tpt: 'Trumpet',
    vibes: 'Vibraphone', marimba: 'Marimba', xylo: 'Xylophone', glock: 'Glockenspiel', kal: 'Kalimba', steel: 'Steel drum', hang: 'Hang drum', chime: 'Hand chimes', zither: 'Zither',
    choir: 'Choir', vox: 'Vocal chop', slead: 'Synth lead', pluck: 'Synth pluck', sig: 'Track’s own bell',
  };

  // ------------------------------------------------------------------ concepts
  // Same fields as in cine-compose.js, plus: bass (synth / upright / none), hr (bars per chord), swing, kit (drum kit),
  // plain (don't double the lead), and L: extra layers with the intensity (th) at which they join.
  const NEW = {
    8: { // Suspense
      kind: 'dread', meters: [4, 4, 4, 6], modes: ['aeolian', 'phrygian', 'harmonic', 'aeolian'], arcs: ['flat', 'stairs', 'late', 'slow', 'wave'],
      accomp: ['none', 'none', 'pizz', 'piano'], leads: { A: [null, null, 'clar', 'piano', 'vibes'], A2: [null, 'vc', 'bsn', 'sig'], B: ['vln', 'horn', null], C: [null, 'sig', 'clar'] },
      counter: ['vc', 'clar', 'bsn'], bed: [0.2, 0.34, 0.5, 0.64], perc: 1, brass: 0.75, ost: 0.6, rubato: 0.1, hall: [2.4, 3.2], tex: 1, color: 0.25, felt: 0.6, trem: 0.6, hr: [1, 2, 2],
      kit: ['tense', 'heart'], words: 'dark', L: { seq: { inst: ['seq', 'c_pizz', 'c_marimba'], th: 0.14, g: 0.5 }, tick: { th: 0.1, p: 0.8 }, drone: { p: 0.8, g: 0.5 } },
    },
    9: { // Action
      kind: 'rush', meters: [4, 4, 4, 6], modes: ['aeolian', 'phrygian', 'dorian', 'harmonic'], arcs: ['pulse', 'drop', 'build', 'stairs', 'bookend'],
      accomp: ['spic'], leads: { A: [null, 'horn', 'vc'], A2: ['horn', 'tpt', 'vln'], B: ['vln', 'horn', 'tpt'], C: [null, 'sig', 'vc'] },
      counter: ['horn', 'vc'], bed: [0.3, 0.4, 0.5, 0.6], perc: 3, brass: 0.5, ost: 1, rubato: 0, hall: [1.8, 2.4], tex: 0.4, color: 0.1, felt: 0, grid: 0.25, chug: true, stinger: true,
      kit: ['hybrid', 'metal'], bass: 'both', words: 'heroic', L: { seq: { inst: ['seq'], th: 0.2, g: 0.42 }, sbass: { th: 0.3, g: 0.62 }, stabs: { th: 0.6, g: 0.8 }, runs: { p: 0.9 }, braam: { th: 0.85, p: 0.4 } },
    },
    10: { // Mystery
      kind: 'score', meters: [4, 3, 6, 4], modes: ['harmonic', 'dorian', 'lydian', 'aeolian'], arcs: ['arch', 'wave', 'flat', 'twopeaks'],
      accomp: ['harp', 'vibes', 'sigarp', 'pizz'], leads: { A: ['clar', 'bsn', 'chime', 'flute'], A2: ['flute', 'clar', 'vibes', 'solo'], B: ['vln', 'solo', 'flute'], C: ['sig', 'chime', null] },
      counter: ['bsn', 'clar', 'vc'], bed: [0.24, 0.32, 0.42, 0.56], perc: 0, brass: 9, ost: 0.3, rubato: 0.7, hall: [3, 4.2], tex: 1, color: 0.45, felt: 0.5, ceil: 0.82, trem: 0.55, hr: [1, 1, 2],
      kit: ['none', 'quiet'], words: 'dark', L: { drone: { p: 0.4, g: 0.4 }, choir: { th: 0.5, p: 0.4, g: 0.45 } },
    },
    11: { // Noir
      kind: 'score', meters: [4, 4, 4, 3], modes: ['dorian', 'harmonic', 'aeolian'], arcs: ['flat', 'wave', 'arch', 'bookend'],
      accomp: ['vibes', 'piano', 'vibes'], leads: { A: ['sax', 'tpt', 'sax', 'vibes'], A2: ['tpt', 'piano', 'clar', 'sax'], B: ['sax', 'tpt', 'sax'], C: ['vibes', 'piano', null] },
      counter: ['clar', 'vc', 'bsn'], bed: [0.36, 0.42, 0.5, 0.66], perc: 0, brass: 9, ost: 0, rubato: 0.5, hall: [1.6, 2.2], tex: 0.4, color: 1, felt: 0.4, ceil: 0.76, swing: 0.64, plain: true,
      kit: ['noir'], bass: 'upright', words: 'night', L: {},
    },
    12: { // Horror
      kind: 'dread', meters: [4, 4, 3], modes: ['phrygian', 'harmonic', 'phrygian'], arcs: ['late', 'drop', 'slow', 'wave'],
      accomp: ['none', 'none', 'sigarp', 'hpsi'], leads: { A: [null, 'sig', 'chime', 'solo'], A2: [null, 'solo', 'bsn', 'choir'], B: [null, 'vln', 'choir'], C: [null, 'sig', 'chime'] },
      counter: ['vc', 'bsn', 'clar'], bed: [0.2, 0.42, 0.6, 0.9], perc: 1, brass: 0.7, ost: 0.25, rubato: 0.6, hall: [3.6, 5], tex: 1, color: 0, felt: 0.7, trem: 0.6, hr: [2, 2, 1],
      kit: ['none', 'heart'], words: 'dark', L: { cluster: { th: 0.16, g: 0.5 }, drone: { p: 1, g: 0.62 }, braam: { th: 0.72, p: 0.6 }, lowpiano: { p: 0.8 }, choir: { th: 0.4, p: 0.5, g: 0.42 } },
    },
    13: { // Dark ambient
      kind: 'dread', meters: [4], modes: ['aeolian', 'phrygian', 'dorian'], arcs: ['flat', 'arch', 'slow', 'wave', 'falling'],
      accomp: ['none'], leads: { A: [null, 'sig', 'bsn'], A2: [null, 'sig', 'vc', 'choir'], B: [null, 'horn', 'choir', 'solo'], C: [null, 'sig'] },
      counter: ['vc', 'bsn'], bed: [0.4, 0.46, 0.7, 0.9], perc: 0, brass: 9, ost: 0, rubato: 0.5, hall: [5, 6], tex: 1, color: 0.35, felt: 1, ceil: 0.68, hr: [2, 2, 4], plain: true,
      kit: ['none', 'none', 'heart'], bass: 'none', words: 'dark', L: { drone: { p: 1, g: 0.75 }, pad: { inst: ['pad', 'pad', 'choir'], th: 0.05, g: 0.6 }, choir: { th: 0.5, p: 0.5, g: 0.4 } },
    },
    14: { // Synth pulse
      kind: 'score', meters: [4], modes: ['aeolian', 'aeolian', 'dorian', 'mixolydian', 'ionian'], arcs: ['pulse', 'build', 'drop', 'stairs', 'flat'],
      accomp: ['none', 'none', 'piano'], leads: { A: [null, 'piano', 'slead'], A2: ['slead', 'piano', 'sig', 'vc'], B: ['slead', 'slead', 'vln'], C: ['sig', null, 'piano'] },
      counter: ['vc', 'horn'], bed: [0.5, 0.56, 0.64, 0.8], perc: 0, brass: 9, ost: 0.1, rubato: 0, hall: [2.2, 3], tex: 0.7, color: 0.6, felt: 0.4, hr: [1, 2, 2],
      kit: ['synth'], bass: 'synth', words: 'space', L: { seq: { inst: ['seq'], th: 0.05, g: 0.72, two: true }, pad: { inst: ['pad'], th: 0.2, g: 0.55 }, sbass: { th: 0.34, g: 0.75 } },
    },
    15: { // Hybrid trailer
      kind: 'epic', meters: [4, 4, 3], modes: ['aeolian', 'harmonic', 'aeolian', 'phrygian'], arcs: ['drop', 'stairs', 'twopeaks', 'late'],
      accomp: ['spic', 'none', 'piano'], leads: { A: ['piano', 'vc', null, 'sig'], A2: ['horn', 'vc', 'choir'], B: ['vln', 'horn', 'vln'], C: ['piano', 'sig', 'solo'] },
      counter: ['horn', 'vc'], bed: [0.16, 0.28, 0.4, 0.5], perc: 3, brass: 0.5, ost: 1, rubato: 0.05, hall: [2.4, 3.2], tex: 0.7, color: 0.15, felt: 0.4,
      kit: ['hybrid', 'metal'], bass: 'both', words: 'heroic', L: { seq: { inst: ['seq'], th: 0.3, g: 0.4 }, sbass: { th: 0.55, g: 0.6 }, stabs: { th: 0.75, g: 0.8, p: 0.6 }, braam: { th: 0.6, p: 1 }, choir: { th: 0.7, p: 0.85, g: 0.6 }, runs: { p: 0.5 }, tick: { th: 0.1, p: 0.5 } },
    },
    16: { // Tragedy
      kind: 'soft', meters: [4, 3, 4], modes: ['aeolian', 'harmonic', 'aeolian', 'dorian'], arcs: ['arch', 'falling', 'twopeaks', 'slow', 'late'],
      accomp: ['none', 'piano', 'harp'], leads: { A: ['vc', 'solo', 'oboe', 'bsn'], A2: ['solo', 'oboe', 'horn', 'choir'], B: ['vln'], C: ['solo', 'clar', 'vc'] },
      counter: ['vc', 'clar', 'horn'], bed: [0.06, 0.12, 0.2, 0.34], perc: 0, brass: 0.74, ost: 0, rubato: 1.5, hall: [3, 4], tex: 0.4, color: 0.45, felt: 0.7,
      kit: ['none'], words: 'gentle', L: { choir: { th: 0.6, p: 0.6, g: 0.5 }, tolls: { p: 0.45 } },
    },
    17: { // Main title
      kind: 'epic', meters: [4, 4, 4, 6], modes: ['ionian', 'mixolydian', 'lydian', 'ionian'], arcs: ['bookend', 'build', 'twopeaks', 'wave'],
      accomp: ['spic', 'harp'], leads: { A: ['horn', 'tpt', 'horn', 'flute'], A2: ['tpt', 'vln', 'oboe'], B: ['vln', 'tpt', 'horn'], C: ['flute', 'clar', 'solo'] },
      counter: ['horn', 'vc', 'bsn'], bed: [0.16, 0.24, 0.3, 0.4], perc: 2, brass: 0.4, ost: 0.6, rubato: 0.2, hall: [2.4, 3], tex: 0.2, color: 0.3, felt: 0,
      kit: ['march'], words: 'heroic', L: { runs: { p: 1 }, stabs: { th: 0.7, g: 0.7, p: 0.7 }, choir: { th: 0.85, p: 0.4, g: 0.5 } },
    },
    18: { // Adventure
      kind: 'epic', meters: [4, 6, 3, 6], modes: ['ionian', 'mixolydian', 'lydian', 'dorian'], arcs: ['bookend', 'wave', 'build', 'pulse'],
      accomp: ['spic', 'harp', 'guitar'], leads: { A: ['flute', 'horn', 'clar', 'solo'], A2: ['horn', 'tpt', 'oboe'], B: ['vln', 'horn'], C: ['flute', 'oboe', 'chime'] },
      counter: ['vc', 'horn', 'bsn'], bed: [0.2, 0.28, 0.36, 0.46], perc: 2, brass: 0.55, ost: 1, rubato: 0.15, hall: [2, 2.8], tex: 0.4, color: 0.25, felt: 0,
      kit: ['folk', 'folk', 'march'], words: 'heroic', L: { runs: { p: 0.9 }, stabs: { th: 0.8, g: 0.55, p: 0.4 } },
    },
    19: { // Minimalism
      kind: 'score', meters: [4, 4, 6, 3], modes: ['ionian', 'lydian', 'dorian', 'aeolian', 'mixolydian'], arcs: ['stairs', 'slow', 'flat', 'wave'],
      accomp: ['marimba', 'piano', 'vibes', 'harp'], leads: { A: [null, 'clar', 'piano', null], A2: ['clar', 'solo', 'flute', 'vc'], B: ['vln', 'solo', 'flute'], C: ['sig', 'vibes', null] },
      counter: ['clar', 'vc', 'bsn'], bed: [0.3, 0.38, 0.46, 0.58], perc: 0, brass: 0.86, ost: 0.4, rubato: 0.1, hall: [1.8, 2.6], tex: 0.4, color: 0.8, felt: 0.4, hr: [2, 2, 4, 1], ceil: 0.9,
      kit: ['none', 'none', 'quiet'], words: 'gentle', L: { seq: { inst: ['c_marimba', 'c_vibes', 'c_pizz', 'c_marimba'], th: 0.08, g: 0.62, two: true } },
    },
    20: { // Western
      kind: 'score', meters: [4, 4, 6], modes: ['aeolian', 'dorian', 'mixolydian', 'aeolian'], arcs: ['build', 'late', 'bookend', 'wave'],
      accomp: ['guitar'], leads: { A: ['harm', 'harm', 'sig', 'guitar'], A2: ['tpt', 'solo', 'harm'], B: ['vln', 'tpt', 'harm'], C: ['harm', 'guitar', 'chime'] },
      counter: ['vc', 'horn'], bed: [0.4, 0.46, 0.54, 0.64], perc: 1, brass: 0.75, ost: 0.2, rubato: 0.4, hall: [2.2, 3], tex: 0.6, color: 0.15, felt: 0,
      kit: ['western'], bass: 'upright', words: 'west', L: { tolls: { p: 0.7 }, choir: { th: 0.7, p: 0.6, g: 0.5 } },
    },
    21: { // Quirky
      kind: 'score', meters: [4, 4, 3, 6], modes: ['ionian', 'harmonic', 'lydian', 'mixolydian'], arcs: ['flat', 'wave', 'pulse', 'twopeaks'],
      accomp: ['pizz', 'pizz', 'hpsi', 'marimba'], leads: { A: ['bsn', 'clar', 'xylo'], A2: ['clar', 'flute', 'oboe'], B: ['flute', 'xylo', 'clar'], C: ['bsn', 'chime', 'xylo'] },
      counter: ['bsn', 'clar'], bed: [0.6, 0.62, 0.7, 0.8], perc: 0, brass: 9, ost: 0, rubato: 0.2, hall: [1.1, 1.6], tex: 0, color: 0.1, felt: 0, ceil: 0.84, plain: true,
      kit: ['quirk'], bass: 'pizz', words: 'quirky', L: { stabs: { th: 0.7, g: 0.4, p: 0.5 } },
    },
    22: { // Space
      kind: 'dread', meters: [4, 6, 3, 4], modes: ['aeolian', 'ionian', 'lydian', 'dorian'], arcs: ['slow', 'stairs', 'late', 'arch'],
      accomp: ['organ', 'none', 'piano'], leads: { A: [null, 'organ', 'sig', 'slead'], A2: ['slead', 'organ', 'solo'], B: ['vln', 'organ', 'slead'], C: ['sig', null, 'piano'] },
      counter: ['vc', 'horn'], bed: [0.3, 0.4, 0.5, 0.62], perc: 1, brass: 0.85, ost: 0.3, rubato: 0.3, hall: [4.6, 6], tex: 1, color: 0.5, felt: 0.8, hr: [1, 2, 2],
      kit: ['none', 'heart'], bass: 'synth', words: 'space', L: { pad: { inst: ['c_organ', 'pad', 'c_organ'], th: 0.1, g: 0.55 }, seq: { inst: ['seq', 'c_vibes'], th: 0.3, g: 0.42 }, sbass: { th: 0.6, g: 0.6, hold: true }, choir: { th: 0.75, p: 0.6, g: 0.5 }, tick: { th: 0.2, p: 0.4 } },
    },
    23: { // Desert
      kind: 'score', meters: [4, 4, 6], modes: ['phrygian', 'harmonic', 'dorian', 'phrygian'], arcs: ['pulse', 'wave', 'build', 'late'],
      accomp: ['zither', 'none', 'zither'], leads: { A: ['zither', 'flute', 'solo'], A2: ['solo', 'oboe', 'vc', 'clar'], B: ['vln', 'solo', 'flute'], C: ['flute', 'zither', 'vc'] },
      counter: ['vc', 'clar'], bed: [0.34, 0.44, 0.52, 0.6], perc: 1, brass: 0.8, ost: 0.4, rubato: 0.3, hall: [2.2, 3], tex: 0.8, color: 0, felt: 0, hr: [1, 2],
      kit: ['hand'], words: 'west', L: { drone: { p: 0.9, g: 0.5 }, choir: { th: 0.7, p: 0.4, g: 0.45 } },
    },
  };
  // more shapes and instruments for the first eight styles
  const MORE = {
    0: { arcs: ['wave', 'falling', 'late'], leads: { A: ['vc', 'horn'], A2: ['bsn'], C: ['vibes'] }, accomp: ['harp'], words: 'gentle' },
    1: { arcs: ['flat', 'wave', 'falling'], leads: { A: ['vibes', 'sig'], A2: ['clar'], C: [null] }, words: 'gentle', L: { pad: { inst: ['pad'], th: 0.1, g: 0.42, p: 0.6 } } },
    2: { arcs: ['stairs', 'pulse', 'drop'], leads: { A: ['clar'], A2: ['tpt'] }, accomp: ['marimba'], words: 'gentle', L: { runs: { p: 0.5 } } },
    3: { arcs: ['falling', 'late', 'flat'], leads: { A: ['harm', 'oboe'], C: ['vibes'] }, words: 'gentle' },
    4: { arcs: ['stairs', 'drop', 'bookend', 'late'], leads: { A2: ['tpt', 'choir'] }, words: 'heroic', L: { choir: { th: 0.8, p: 0.7, g: 0.55 }, runs: { p: 0.6 }, stabs: { th: 0.85, g: 0.6, p: 0.4 } } },
    5: { arcs: ['wave', 'flat', 'bookend'], leads: { A: ['bsn'], C: ['flute'] }, accomp: ['hpsi'], words: 'gentle' },
    6: { arcs: ['wave', 'late', 'stairs'], leads: { A: ['vibes', 'choir'], C: ['choir'] }, accomp: ['vibes'], words: 'space', L: { choir: { th: 0.45, p: 0.8, g: 0.55 }, runs: { p: 0.4 } } },
    7: { arcs: ['falling', 'late', 'drop', 'wave'], leads: { A: ['bsn'], A2: ['choir'] }, words: 'dark', L: { drone: { p: 0.6, g: 0.5 }, choir: { th: 0.6, p: 0.5, g: 0.45 }, tolls: { p: 0.3 } } },
  };

  const WORDS = {
    dark: [['Hollow', 'Buried', 'Cold', 'Silent', 'Black', 'Watching', 'Broken', 'Pale', 'Unseen', 'Narrow', 'Sunken', 'Locked', 'Nameless', 'Blind', 'Crooked', 'Fallen'], ['Room', 'Witness', 'Corridor', 'Water', 'Signal', 'Hour', 'Mirror', 'House', 'Trail', 'Frost', 'Evidence', 'Static', 'Teeth', 'Harbour', 'Ritual', 'Wire']],
    heroic: [['Rising', 'Iron', 'Last', 'Unbroken', 'Burning', 'First', 'Northern', 'Relentless', 'Golden', 'Titan', 'Crimson', 'Endless', 'Storm', 'Rival', 'Open', 'Thunder'], ['Crown', 'Charge', 'Banner', 'Summit', 'Empire', 'Pursuit', 'Oath', 'Frontier', 'Legion', 'Ascent', 'Sky', 'Verdict', 'Voyage', 'Engine', 'Dawn', 'Stand']],
    gentle: [['Fading', 'Paper', 'Winter', 'Gentle', 'Unspoken', 'Weightless', 'Amber', 'Quiet', 'Drifting', 'Forgotten', 'Slow', 'Borrowed', 'Early', 'Folded', 'Faint', 'Tender'], ['Memories', 'Letters', 'Goodbye', 'Home', 'Tides', 'Rivers', 'Embers', 'Seasons', 'Hours', 'Gardens', 'Morning', 'Snow', 'Windows', 'Orchard', 'Photograph', 'Lantern']],
    night: [['Midnight', 'Velvet', 'Smoke', 'Rain', 'Last Call', 'Neon', 'Backstreet', 'Cheap', 'Double', 'After', 'Cold', 'Long'], ['Alibi', 'District', 'Case', 'Avenue', 'Motive', 'Cigarette', 'Shadow', 'Detective', 'Hotel', 'Lounge', 'Bourbon', 'Confession']],
    space: [['Orbital', 'Zero', 'Distant', 'Solar', 'Binary', 'Silent', 'Glass', 'Infinite', 'Lunar', 'Electric', 'Deep', 'Phantom'], ['Horizon', 'Gravity', 'Signal', 'Array', 'Drift', 'Circuit', 'Vessel', 'Relay', 'Meridian', 'Docking', 'Transit', 'Aurora']],
    west: [['Dust', 'Red', 'Dry', 'Lonesome', 'Burnt', 'Salt', 'Copper', 'Sun', 'Far', 'Old', 'Bone', 'Wandering'], ['Canyon', 'Caravan', 'Riders', 'Mesa', 'Standoff', 'Dunes', 'Trail', 'Mirage', 'Outpost', 'River', 'Bazaar', 'Mile']],
    quirky: [['Tiptoe', 'Clever', 'Wobbly', 'Sneaky', 'Curious', 'Tiny', 'Polka-Dot', 'Mischief', 'Sideways', 'Upside', 'Nosy', 'Rubber'], ['Plan', 'Neighbour', 'Heist', 'Inventor', 'Parade', 'Penguin', 'Teapot', 'Errand', 'Detour', 'Trousers', 'Secret', 'Circus']],
  };

  WORDS.action = MG.NAME_WORDS.action;
  WORDS.podcast = MG.NAME_WORDS.podcast;

  const cache = {};
  // orchestral styles that only live in other moods
  NEW.celtic = {
    kind: 'score', meters: [6, 6, 4, 3], modes: ['mixolydian', 'dorian', 'ionian', 'dorian'], arcs: ['build', 'wave', 'twopeaks', 'stairs', 'bookend'],
    accomp: ['guitar', 'harp', 'guitar'], leads: { A: ['flute', 'solo', 'oca', 'acc'], A2: ['solo', 'flute', 'harm'], B: ['solo', 'vln', 'flute'], C: ['flute', 'oca', 'vc'] },
    counter: ['vc', 'clar', 'horn'], bed: [0.3, 0.4, 0.5, 0.62], perc: 1, brass: 0.86, ost: 0.4, rubato: 0.2, hall: [1.8, 2.6], tex: 0.4, color: 0.25, felt: 0,
    kit: ['folk'], bass: 'upright', words: 'heroic', L: { drone: { p: 0.5, g: 0.35 }, runs: { p: 0.4 } },
  };
  // ---- fast ones. grid: the string figure's note length in beats; chug: the double basses strike a rhythm instead of holding notes
  NEW.sprint = { // everything at a run
    kind: 'rush', meters: [4, 4, 4, 6], modes: ['aeolian', 'harmonic', 'dorian', 'phrygian'], arcs: ['pulse', 'drop', 'bookend'],
    accomp: ['spic'], leads: { A: ['horn', 'vc', 'vln'], A2: ['tpt', 'vln', 'horn'], B: ['vln', 'horn', 'tpt'], C: [null, 'vc', 'sig'] },
    counter: ['horn', 'vc'], bed: [0.4, 0.48, 0.56, 0.66], perc: 3, brass: 0.45, ost: 1, rubato: 0, hall: [1.6, 2.1], tex: 0.2, color: 0.1, felt: 0, grid: 0.25, chug: true, stinger: true,
    kit: ['sprint', 'sprint', 'drive'], words: 'action', mix: { drums: 2, bass: 2 }, L: { stabs: { th: 0.45, g: 0.8 }, runs: { p: 1 }, seq: { inst: ['seq'], th: 0.35, g: 0.32, p: 0.4 } },
  };
  NEW.hybridx = { // orchestra and electronics together
    kind: 'rush', meters: [4], modes: ['aeolian', 'phrygian', 'harmonic', 'dorian'], arcs: ['pulse', 'drop', 'bookend'],
    accomp: ['spic'], leads: { A: ['horn', 'vc', null, 'slead'], A2: ['horn', 'tpt', 'slead'], B: ['vln', 'horn', 'tpt'], C: [null, 'sig', 'vc'] },
    counter: ['horn', 'vc'], bed: [0.36, 0.46, 0.54, 0.64], perc: 3, brass: 0.5, ost: 1, rubato: 0, hall: [1.6, 2.2], tex: 0.4, color: 0.1, felt: 0, grid: 0.25, stinger: true,
    kit: ['hybrid', 'drive', 'metal'], bass: 'both', words: 'action', mix: { drums: 1.5 }, L: { seq: { inst: ['seq'], th: 0.12, g: 0.46 }, sbass: { th: 0.2, g: 0.68 }, stabs: { th: 0.5, g: 0.8 }, runs: { p: 0.9 }, braam: { th: 0.75, p: 0.8 }, choir: { th: 0.75, p: 0.4, g: 0.5 } },
  };
  NEW.war = { // drums first, everything else shouts over them
    kind: 'rush', meters: [4, 4, 6], modes: ['phrygian', 'aeolian', 'harmonic'], arcs: ['pulse', 'drop', 'stairs'],
    accomp: ['spic', 'none'], leads: { A: ['horn', 'vc', 'choir'], A2: ['horn', 'choir', 'tpt'], B: ['horn', 'choir', 'vln'], C: [null, 'solo', 'zither'] },
    counter: ['vc', 'horn'], bed: [0.4, 0.5, 0.6, 0.72], perc: 3, brass: 0.5, ost: 0.7, rubato: 0, hall: [2.2, 3], tex: 0.5, color: 0, felt: 0, chug: true, stinger: true, hr: [2, 1, 2],
    kit: ['taiko', 'war', 'taiko'], words: 'heroic', mix: { drums: 3, bass: 1 }, L: { drone: { p: 0.8, g: 0.45 }, choir: { th: 0.55, p: 0.8, g: 0.55 }, braam: { th: 0.7, p: 0.7 }, stabs: { th: 0.6, g: 0.75, p: 0.7 } },
  };
  NEW.race = { // a clock that will not stop
    kind: 'rush', meters: [4], modes: ['aeolian', 'dorian', 'harmonic', 'aeolian'], arcs: ['pulse', 'stairs', 'build'],
    accomp: ['piano', 'spic', 'piano'], leads: { A: ['piano', 'vc', 'vln'], A2: ['vln', 'horn', 'piano'], B: ['vln', 'horn'], C: [null, 'sig', 'piano'] },
    counter: ['vc', 'horn'], bed: [0.3, 0.4, 0.5, 0.6], perc: 2, brass: 0.62, ost: 1, rubato: 0, hall: [1.8, 2.4], tex: 0.5, color: 0.3, felt: 0, grid: 0.25, chug: true, stinger: true,
    kit: ['drive', 'tense', 'drive'], words: 'action', L: { tick: { th: 0.05, p: 1 }, seq: { inst: ['seq', 'c_marimba'], th: 0.1, g: 0.5 }, sbass: { th: 0.45, g: 0.6, p: 0.7 }, stabs: { th: 0.7, g: 0.6, p: 0.6 }, runs: { p: 0.7 } },
  };
  NEW.cavalry = { // brass and hooves
    kind: 'rush', meters: [4, 4, 6], modes: ['ionian', 'mixolydian', 'dorian', 'ionian'], arcs: ['bookend', 'pulse', 'wave'],
    accomp: ['spic'], leads: { A: ['horn', 'tpt'], A2: ['tpt', 'horn', 'vln'], B: ['vln', 'tpt', 'horn'], C: ['flute', 'clar', 'oboe'] },
    counter: ['horn', 'vc', 'bsn'], bed: [0.36, 0.44, 0.5, 0.6], perc: 3, brass: 0.4, ost: 1, rubato: 0, hall: [2, 2.6], tex: 0.1, color: 0.25, felt: 0, chug: true, stinger: true,
    kit: ['gallop', 'gallop', 'march'], words: 'heroic', mix: { drums: 1.5, bass: 1.5 }, L: { runs: { p: 1 }, stabs: { th: 0.5, g: 0.75 } },
  };
  NEW.outlaw = { // a chase on horseback
    kind: 'rush', meters: [4], modes: ['aeolian', 'dorian', 'aeolian', 'mixolydian'], arcs: ['pulse', 'bookend', 'wave'],
    accomp: ['guitar'], leads: { A: ['tpt', 'harm', 'guitar'], A2: ['solo', 'tpt', 'harm'], B: ['vln', 'tpt', 'horn'], C: ['harm', 'guitar', 'chime'] },
    counter: ['horn', 'vc'], bed: [0.4, 0.5, 0.56, 0.66], perc: 2, brass: 0.62, ost: 0.8, rubato: 0, hall: [1.8, 2.4], tex: 0.2, color: 0.1, felt: 0, stinger: true,
    kit: ['gallop'], bass: 'upright', words: 'west', L: { tolls: { p: 0.4 }, choir: { th: 0.7, p: 0.5, g: 0.5 }, stabs: { th: 0.6, g: 0.6, p: 0.7 }, runs: { p: 0.6 } },
  };
  NEW.circus = { // the clowns have taken the car
    kind: 'rush', meters: [4], modes: ['ionian', 'harmonic', 'ionian'], arcs: ['pulse', 'wave', 'bookend'],
    accomp: ['pizz', 'hpsi', 'marimba'], leads: { A: ['clar', 'xylo', 'bsn'], A2: ['xylo', 'flute', 'tpt'], B: ['flute', 'xylo', 'tpt', 'clar'], C: ['bsn', 'oboe'] },
    counter: ['bsn', 'clar'], bed: [0.7, 0.72, 0.8, 0.9], perc: 1, brass: 9, ost: 0, rubato: 0, hall: [1, 1.4], tex: 0, color: 0.1, felt: 0, plain: true, stinger: true,
    kit: ['circus'], bass: 'pizz', words: 'quirky', L: { stabs: { th: 0.6, g: 0.42, p: 0.7 }, runs: { p: 0.8 } },
  };
  // ---- the montage that opens an interview: a thin bed under the voices, builds that stop dead, then the drop.
  // The tune stays out of the way (quiet: how many seconds may pass without one). climb: strings that go up step by step in a build-up.
  NEW.coldopen = { // a clock, a pulse, and strings that close in
    kind: 'tease', meters: [4], modes: ['aeolian', 'harmonic', 'aeolian', 'phrygian'], arcs: ['stairs', 'drop', 'build'],
    accomp: ['none', 'none', 'spic', 'pizz'], leads: { A: [null, 'piano', 'sig'], A2: ['vc', 'piano', null], B: ['vln', 'horn', 'vc'], C: ['piano', 'sig'] },
    counter: ['vc', 'horn'], bed: [0.34, 0.46, 0.6, 0.72], perc: 2, brass: 0.74, ost: 1, rubato: 0, hall: [1.7, 2.3], tex: 0.7, color: 0.2, felt: 0.6, trem: 0.55, hr: [2, 1, 2], quiet: 24, stinger: true,
    kit: ['tease', 'hybrid'], bass: 'both', words: 'podcast', L: { tick: { th: 0.05, p: 1, rush: true }, seq: { inst: ['seq', 'seq', 'c_pizz'], th: 0.1, g: 0.5 }, climb: { g: 0.6 }, sbass: { th: 0.55, g: 0.62 }, lowpiano: { p: 0.6 }, drone: { p: 0.6, g: 0.4 }, stabs: { th: 0.75, g: 0.7, p: 0.6 }, braam: { th: 0.8, p: 0.6 }, runs: { p: 0.4 } },
  };
  NEW.shock = { // slow, low and heavy
    kind: 'tease', meters: [4], modes: ['phrygian', 'harmonic', 'aeolian'], arcs: ['drop', 'stairs', 'late'],
    accomp: ['none', 'none', 'sigarp'], leads: { A: [null, 'sig', 'vc'], A2: ['vc', 'bsn', null], B: ['horn', 'choir', 'vc'], C: ['sig', 'solo', null] },
    counter: ['vc', 'horn'], bed: [0.3, 0.44, 0.62, 0.8], perc: 2, brass: 0.6, ost: 0.6, rubato: 0, hall: [2.1, 2.8], tex: 1, color: 0.05, felt: 0.7, trem: 0.7, hr: [2, 2, 1], quiet: 24, stinger: true,
    kit: ['tease', 'metal'], bass: 'both', words: 'podcast', L: { braam: { th: 0.6, p: 1 }, lowpiano: { p: 1 }, drone: { p: 1, g: 0.55 }, climb: { g: 0.55 }, sbass: { th: 0.4, g: 0.55, hold: true }, choir: { th: 0.7, p: 0.7, g: 0.55 }, cluster: { th: 0.3, g: 0.34, p: 0.5 }, tick: { th: 0.05, p: 0.35, rush: true } },
  };
  NEW.confess = { // a voice that breaks: felt piano, one cello, then all the strings
    kind: 'tease', shapes: ['stops', 'stops', 'stops', 'stops', 'verse'], starts: ['cold', 'cold', 'hook', 'short'], meters: [4, 4, 6], modes: ['aeolian', 'ionian', 'aeolian', 'dorian'], arcs: ['build', 'twopeaks', 'slow'],
    accomp: ['piano', 'piano', 'pulse'], leads: { A: ['vc', null, 'solo'], A2: ['solo', 'vc', 'clar'], B: ['vln', 'vln', 'solo'], C: ['piano', 'vc', null] },
    counter: ['vc', 'horn', 'clar'], bed: [0.24, 0.36, 0.48, 0.6], perc: 1, brass: 0.84, ost: 0.4, rubato: 0.4, hall: [2.2, 3], tex: 0.6, color: 0.45, felt: 0.9, hr: [1, 1, 2], quiet: 20,
    kit: ['none', 'none', 'quiet'], words: 'podcast', L: { drone: { p: 0.3, g: 0.3 }, climb: { g: 0.42 } },
  };
  NEW.deadline = { // seconds left
    kind: 'tease', meters: [4], modes: ['aeolian', 'dorian', 'harmonic', 'aeolian'], arcs: ['pulse', 'stairs', 'build'],
    accomp: ['spic', 'piano', 'spic'], leads: { A: [null, 'piano', null], A2: ['vc', 'horn', 'piano'], B: ['vln', 'horn'], C: ['piano', null] },
    counter: ['vc', 'horn'], bed: [0.42, 0.52, 0.62, 0.72], perc: 2, brass: 0.7, ost: 1, rubato: 0, hall: [1.5, 2], tex: 0.4, color: 0.2, felt: 0, grid: 0.25, chug: true, hr: [2, 1], quiet: 22, stinger: true,
    kit: ['drive', 'tease', 'tense'], words: 'podcast', mix: { drums: -4.5, chords: 1 }, L: { tick: { th: 0.05, p: 1, rush: true }, seq: { inst: ['seq', 'c_marimba'], th: 0.2, g: 0.42 }, climb: { g: 0.6 }, sbass: { th: 0.6, g: 0.6, p: 0.7 }, stabs: { th: 0.75, g: 0.65, p: 0.6 }, runs: { p: 0.6 } },
  };
  NEW.founder = { // from nothing to the top
    kind: 'tease', meters: [4], modes: ['ionian', 'mixolydian', 'aeolian', 'ionian'], arcs: ['build', 'stairs', 'twopeaks'],
    accomp: ['pulse', 'pulse', 'piano', 'spic'], leads: { A: [null, 'piano', 'vc'], A2: ['horn', 'vc', 'solo'], B: ['vln', 'horn', 'vln'], C: ['piano', 'solo'] },
    counter: ['vc', 'horn'], bed: [0.34, 0.44, 0.54, 0.66], perc: 2, brass: 0.68, ost: 1, rubato: 0.05, hall: [1.8, 2.4], tex: 0.5, color: 0.3, felt: 0.2, hr: [1, 1, 2], quiet: 22, stinger: true,
    kit: ['drive', 'tease'], bass: 'both', words: 'podcast', L: { seq: { inst: ['seq', 'c_marimba'], th: 0.4, g: 0.34, p: 0.7 }, climb: { g: 0.45 }, sbass: { th: 0.6, g: 0.6 }, choir: { th: 0.82, p: 0.5, g: 0.5 }, runs: { p: 0.7 } },
  };
  NEW.insight = { // a thought that keeps unfolding
    kind: 'tease', meters: [4], modes: ['dorian', 'lydian', 'aeolian', 'ionian'], arcs: ['stairs', 'wave', 'build'],
    accomp: ['marimba', 'pizz', 'vibes'], leads: { A: [null, 'clar', 'sig'], A2: ['vibes', 'clar', 'flute'], B: ['vln', 'flute', 'slead'], C: ['sig', 'vibes'] },
    counter: ['clar', 'vc'], bed: [0.36, 0.48, 0.58, 0.7], perc: 1, brass: 0.88, ost: 0.6, rubato: 0, hall: [1.6, 2.2], tex: 0.7, color: 0.55, felt: 0.3, hr: [2, 1, 2], quiet: 20, stinger: true,
    kit: ['synth', 'tense'], bass: 'synth', words: 'podcast', mix: { drums: -5, bass: 1 }, L: { seq: { inst: ['seq', 'c_marimba', 'c_pizz'], th: 0.08, g: 0.52, two: true }, climb: { g: 0.4 }, pad: { inst: ['pad'], th: 0.3, g: 0.4 }, sbass: { th: 0.42, g: 0.66 }, tick: { th: 0.05, p: 0.4, rush: true } },
  };
  NEW.casefile = { // somebody knows what happened
    kind: 'tease', meters: [4, 4, 3], modes: ['aeolian', 'dorian', 'phrygian', 'harmonic'], arcs: ['late', 'wave', 'drop'],
    accomp: ['none', 'vibes', 'piano'], leads: { A: ['clar', null, 'bsn', 'piano'], A2: ['vc', 'clar', 'sig'], B: ['vc', 'solo', 'vln'], C: ['piano', 'sig', null] },
    counter: ['vc', 'clar', 'bsn'], bed: [0.26, 0.38, 0.5, 0.64], perc: 1, brass: 0.86, ost: 0.6, rubato: 0.1, hall: [2, 2.7], tex: 0.9, color: 0.3, felt: 0.7, trem: 0.8, hr: [2, 1, 2], quiet: 22,
    kit: ['heart', 'tense'], bass: 'upright', words: 'podcast', L: { drone: { p: 0.9, g: 0.45 }, lowpiano: { p: 0.8 }, tick: { th: 0.05, p: 0.6, rush: true }, climb: { g: 0.5 }, cluster: { th: 0.3, g: 0.3, p: 0.35 } },
  };
  NEW.redflag = { // machines that sense something is wrong
    kind: 'tease', meters: [4], modes: ['phrygian', 'aeolian', 'aeolian', 'dorian'], arcs: ['pulse', 'stairs', 'drop'],
    accomp: ['none'], leads: { A: [null, 'sig', null], A2: ['slead', null, 'piano'], B: ['slead', 'vc', 'horn'], C: ['sig', 'piano'] },
    counter: ['vc', 'horn'], bed: [0.56, 0.62, 0.7, 0.84], perc: 0, brass: 9, ost: 0.3, rubato: 0, hall: [1.7, 2.3], tex: 0.8, color: 0.35, felt: 0.4, hr: [2, 2, 4], quiet: 24, stinger: true,
    kit: ['synth'], bass: 'synth', words: 'podcast', L: { seq: { inst: ['seq'], th: 0.05, g: 0.66, two: true }, pad: { inst: ['pad'], th: 0.28, g: 0.48 }, climb: { g: 0.45 }, sbass: { th: 0.36, g: 0.75 }, drone: { p: 0.8, g: 0.42 }, braam: { th: 0.75, p: 0.7 }, tick: { th: 0.05, p: 0.5, rush: true } },
  };
  NEW.question = { // one piano note at a time
    kind: 'tease', shapes: ['stops', 'stops', 'stops', 'stops', 'verse'], starts: ['cold', 'cold', 'hook', 'short'], meters: [4, 4, 3], modes: ['aeolian', 'dorian', 'ionian', 'lydian'], arcs: ['slow', 'arch', 'late'],
    accomp: ['piano', 'none', 'sigarp'], leads: { A: ['piano', 'chime', 'sig'], A2: ['vc', 'clar', 'piano'], B: ['vc', 'vln', 'solo'], C: ['piano', 'chime'] },
    counter: ['clar', 'vc'], bed: [0.36, 0.44, 0.56, 0.7], perc: 0, brass: 9, ost: 0.1, rubato: 0.4, hall: [2.6, 3.4], tex: 1, color: 0.65, felt: 1, ceil: 0.86, hr: [2, 1, 2], quiet: 18,
    kit: ['none', 'heart', 'heart'], bass: 'synth', words: 'podcast', L: { pad: { inst: ['pad'], th: 0.2, g: 0.44 }, sbass: { th: 0.5, g: 0.5, hold: true }, lowpiano: { p: 0.9 }, drone: { p: 0.5, g: 0.35 }, climb: { g: 0.32 } },
  };
  NEW.noreturn = { // the biggest drops
    kind: 'tease', meters: [4], modes: ['aeolian', 'harmonic', 'phrygian', 'aeolian'], arcs: ['drop', 'stairs', 'pulse'],
    accomp: ['spic'], leads: { A: [null, 'vc', 'horn'], A2: ['horn', 'choir', 'vc'], B: ['vln', 'horn', 'choir'], C: ['sig', 'solo', null] },
    counter: ['horn', 'vc'], bed: [0.36, 0.46, 0.56, 0.68], perc: 3, brass: 0.56, ost: 1, rubato: 0, hall: [1.9, 2.5], tex: 0.6, color: 0.1, felt: 0, grid: 0.25, hr: [2, 1], quiet: 20, stinger: true,
    kit: ['hybrid', 'tease', 'metal'], bass: 'both', words: 'podcast', mix: { drums: -1.5, chords: 1 }, L: { braam: { th: 0.75, p: 1 }, choir: { th: 0.72, p: 0.9, g: 0.6 }, seq: { inst: ['seq'], th: 0.14, g: 0.42 }, climb: { g: 0.6 }, sbass: { th: 0.5, g: 0.62 }, stabs: { th: 0.7, g: 0.8 }, runs: { p: 0.7 }, tick: { th: 0.05, p: 0.6, rush: true } },
  };
  /** The rules for one orchestral style: a base concept, plus what this mood changes about it. */
  function concept(i, base, change) {
    if (typeof change === 'string') return NEW[change];
    const key = i + JSON.stringify(change || 0);
    if (cache[key]) return cache[key];
    let c = NEW[i];
    if (!c) {
      const m = MORE[i];
      c = Object.assign({}, base, { arcs: base.arcs.concat(base.arcs, m.arcs), accomp: base.accomp.concat(base.accomp, m.accomp || []), words: m.words, L: m.L || {}, leads: {} });
      for (const k of ['A', 'A2', 'B', 'C']) c.leads[k] = base.leads[k].concat((m.leads && m.leads[k]) || []);
    }
    if (change) c = Object.assign({}, c, change, { L: Object.assign({}, c.L, change.L) });
    return (cache[key] = c);
  }

  // ------------------------------------------------------------------ drum kits
  // Positions on a 16-step bar (12 steps in 3/4 and 6/8), described by their role so one kit fits every metre.
  const evens = (n) => [...Array(n / 2).keys()].map((x) => x * 2), all = (n) => [...Array(n).keys()];
  const ROLES = {
    4: { down: [0], half: [8], back: [4, 12], late: [12], gal: [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15], acc: [0, 3, 6, 8, 11, 14], eig: evens(16), six: all(16), beat: [0, 4, 8, 12], sync: [3, 6, 7, 10, 11, 13, 14], off: [2, 6, 10, 14], none: [] },
    3: { down: [0], half: [8], back: [4, 8], late: [8], gal: [0, 2, 3, 4, 6, 7, 8, 10, 11], acc: [0, 3, 6, 8], eig: evens(12), six: all(12), beat: [0, 4, 8], sync: [3, 6, 7, 10, 11], off: [2, 6, 10], none: [] },
    6: { down: [0], half: [6], back: [6], late: [6], gal: [0, 4, 6, 10], acc: [0, 4, 6, 9], eig: evens(12), six: all(12), beat: [0, 6], sync: [3, 4, 8, 9, 10], off: [4, 10], none: [] },
  };
  // [sound, always here, sometimes here, extra hits at low and full intensity, level, joins at, chance this track uses it]
  const KITS = {
    none: [],
    hybrid: [['skick', 'down', 'sync', 1, 3, 0.9, 0.3, 1], ['giant', 'back', 'sync', 0, 1, 0.8, 0.55, 1], ['ssnr', 'back', 'none', 0, 0, 0.6, 0.62, 0.7], ['shat', 'eig', 'six', 0, 6, 0.4, 0.36, 0.9], ['tom', 'none', 'six', 2, 8, 0.55, 0.45, 0.8], ['anvil', 'down', 'none', 0, 0, 0.4, 0.8, 0.5]],
    metal: [['gran', 'down', 'sync', 0, 2, 0.8, 0.4, 1], ['brake', 'back', 'sync', 0, 2, 0.5, 0.5, 1], ['tom', 'down', 'six', 3, 10, 0.6, 0.34, 1], ['skick', 'beat', 'none', 0, 0, 0.7, 0.62, 0.7], ['tick', 'eig', 'six', 0, 5, 0.4, 0.2, 0.9], ['anvil', 'late', 'none', 0, 0, 0.45, 0.72, 0.6]],
    synth: [['skick', 'beat', 'none', 0, 0, 0.9, 0.5, 0.75], ['skick', 'down', 'sync', 1, 3, 0.8, 0.34, 0.5], ['ssnr', 'back', 'none', 0, 0, 0.62, 0.6, 0.8], ['shat', 'off', 'six', 0, 6, 0.45, 0.42, 1], ['tick', 'none', 'six', 2, 6, 0.4, 0.2, 0.9], ['clap', 'back', 'none', 0, 0, 0.45, 0.74, 0.4]],
    tense: [['tick', 'none', 'six', 2, 6, 0.4, 0.2, 0.9], ['framem', 'down', 'sync', 0, 3, 0.55, 0.4, 0.8], ['wood2', 'none', 'sync', 1, 2, 0.35, 0.3, 0.5], ['skick', 'down', 'sync', 0, 1, 0.7, 0.5, 0.7], ['tom', 'none', 'eig', 1, 5, 0.5, 0.58, 0.7]],
    heart: [['heart', 'down', 'none', 0, 0, 0.8, 0.12, 1], ['shat', 'none', 'eig', 1, 5, 0.3, 0.5, 0.5]],
    quiet: [['shake', 'eig', 'six', 0, 4, 0.35, 0.4, 1], ['frame', 'down', 'sync', 0, 1, 0.45, 0.45, 0.8], ['wood2', 'none', 'sync', 1, 2, 0.28, 0.5, 0.4]],
    noir: [['ride', 'beat', 'off', 1, 2, 1, 0.24, 1], ['snr', 'back', 'sync', 0, 2, 0.85, 0.3, 1], ['shake', 'off', 'none', 0, 0, 0.75, 0.5, 0.5], ['framem', 'down', 'sync', 0, 1, 0.95, 0.34, 0.7]],
    march: [['snr', 'beat', 'six', 3, 9, 0.6, 0.38, 1], ['gran', 'down', 'half', 0, 1, 0.75, 0.45, 1], ['cym', 'down', 'none', 0, 0, 0.3, 0.92, 0.3], ['tamb', 'back', 'eig', 0, 3, 0.4, 0.7, 0.4]],
    folk: [['frame', 'down', 'sync', 1, 3, 0.75, 0.32, 1], ['framem', 'back', 'eig', 1, 4, 0.6, 0.4, 1], ['shake', 'eig', 'six', 0, 6, 0.4, 0.42, 0.9], ['tamb', 'back', 'off', 0, 2, 0.45, 0.6, 0.7], ['clap', 'back', 'none', 0, 0, 0.5, 0.72, 0.4]],
    hand: [['darlo', 'down', 'sync', 1, 3, 0.8, 0.26, 1], ['darhi', 'back', 'six', 1, 6, 0.6, 0.32, 1], ['darsl', 'none', 'sync', 1, 3, 0.6, 0.45, 0.9], ['frame', 'down', 'half', 0, 1, 0.75, 0.4, 0.9], ['shake', 'eig', 'six', 0, 6, 0.36, 0.42, 0.8], ['conga', 'none', 'sync', 1, 3, 0.5, 0.6, 0.6], ['tamb', 'off', 'none', 0, 0, 0.35, 0.66, 0.5]],
    western: [['wood', 'beat', 'sync', 1, 3, 0.38, 0.24, 0.8], ['frame', 'down', 'half', 0, 1, 0.75, 0.36, 1], ['tamb', 'back', 'off', 0, 2, 0.42, 0.44, 0.9], ['whip', 'late', 'none', 0, 0, 0.4, 0.78, 0.5], ['snr', 'none', 'eig', 1, 5, 0.42, 0.62, 0.6]],
    // fast ones
    drive: [['skick', 'beat', 'sync', 0, 2, 0.9, 0.2, 1], ['ssnr', 'back', 'none', 0, 0, 0.62, 0.4, 1], ['shat', 'eig', 'six', 0, 6, 0.42, 0.3, 1], ['giant', 'down', 'sync', 0, 1, 0.75, 0.5, 0.9], ['tom', 'none', 'six', 2, 7, 0.5, 0.55, 0.8], ['clap', 'back', 'none', 0, 0, 0.45, 0.7, 0.5]],
    sprint: [['gran', 'down', 'sync', 0, 2, 0.8, 0.22, 1], ['snr', 'back', 'six', 3, 9, 0.56, 0.28, 1], ['tom', 'acc', 'six', 1, 6, 0.62, 0.34, 1], ['tamb', 'eig', 'none', 0, 0, 0.34, 0.5, 0.7], ['brake', 'late', 'none', 0, 0, 0.42, 0.7, 0.6], ['cym', 'down', 'none', 0, 0, 0.26, 0.9, 0.4]],
    taiko: [['giant', 'down', 'sync', 1, 3, 0.92, 0.15, 1], ['tom', 'acc', 'six', 2, 8, 0.72, 0.2, 1], ['gran', 'half', 'sync', 0, 2, 0.72, 0.4, 1], ['framem', 'none', 'six', 3, 9, 0.55, 0.3, 0.9], ['wood', 'back', 'none', 0, 0, 0.42, 0.5, 0.6], ['shake', 'eig', 'six', 0, 6, 0.5, 0.35, 0.8], ['brake', 'late', 'none', 0, 0, 0.4, 0.75, 0.5]],
    war: [['gran', 'beat', 'none', 0, 0, 0.8, 0.2, 1], ['giant', 'down', 'sync', 0, 2, 0.88, 0.3, 1], ['snr', 'gal', 'six', 0, 3, 0.5, 0.4, 0.9], ['tom', 'none', 'six', 3, 9, 0.62, 0.48, 1], ['anvil', 'late', 'none', 0, 0, 0.42, 0.6, 0.7]],
    gallop: [['snr', 'gal', 'six', 0, 2, 0.5, 0.2, 1], ['gran', 'down', 'half', 0, 1, 0.76, 0.26, 1], ['tamb', 'back', 'off', 0, 2, 0.4, 0.4, 0.9], ['tom', 'gal', 'none', 0, 0, 0.42, 0.6, 0.6], ['cym', 'down', 'none', 0, 0, 0.26, 0.85, 0.4]],
    // almost nothing under a voice, everything after the stop
    tease: [['skick', 'down', 'none', 0, 0, 0.7, 0.3, 1], ['giant', 'down', 'sync', 0, 2, 0.92, 0.6, 1], ['ssnr', 'back', 'none', 0, 0, 0.62, 0.68, 0.8], ['tom', 'none', 'six', 1, 9, 0.62, 0.56, 1], ['shat', 'eig', 'six', 0, 5, 0.36, 0.5, 0.7], ['anvil', 'late', 'none', 0, 0, 0.42, 0.84, 0.5]],
    circus: [['gran', 'beat', 'none', 0, 0, 0.5, 0.18, 1], ['snr', 'off', 'six', 0, 3, 0.62, 0.2, 1], ['wood', 'none', 'eig', 2, 5, 0.7, 0.2, 0.9], ['tamb', 'off', 'none', 0, 0, 0.34, 0.5, 0.7], ['cym', 'down', 'none', 0, 0, 0.24, 0.7, 0.6], ['sleigh', 'beat', 'none', 0, 0, 0.5, 0.6, 0.4]],
    quirk: [['wood', 'none', 'eig', 2, 4, 1, 0.16, 1], ['claves', 'none', 'sync', 1, 2, 0.85, 0.34, 0.6], ['shake', 'off', 'six', 1, 4, 1, 0.24, 0.9], ['conga', 'down', 'sync', 1, 3, 1, 0.26, 0.9], ['sleigh', 'beat', 'none', 0, 0, 0.8, 0.56, 0.5], ['snr', 'back', 'sync', 0, 2, 0.85, 0.36, 0.85]],
  };

  /** The extra layers. K is the composer's toolbox for the song being written. */
  function layers(K) {
    const { cx, R, segs, sections, segAt, Iat, add, D, tb, bpb, beats, bars, meter, dyn, leadOf, barSec, pal, keyPc, minor, sig, again, more, force, opens, closes, climbs, after, mark } = K;
    /** The stretches of a section in which an energy curve stays level: first beat, last beat, strength. Without a curve it is all one. */
    const stretches = (s) => { const out = []; for (let k = 0; k < s.bars; k++) { const b = (s.start + k) * bpb; if (!k || more(b) !== more(b - bpb)) out.push([b, 0, force(s, b)]); out[out.length - 1][1] = b + bpb; } return out; };
    const L = cx.L || {}, r0 = R('layers');
    // every layer decides from its own stream whether this track uses it
    const use = (k) => L[k] && R('use/' + k, k === 'pad' || k === 'tolls' ? 'extras' : '').chance(L[k].p == null ? 1 : L[k].p) ? L[k] : null;
    const endOf = (s) => (s.start + s.bars) * bpb;
    const near = (pc, m) => m + mod12(pc - m); // first note at or above m
    const holds = (g) => g.b + g.d;

    // ---------------- pulse: a repeating pattern of chord notes (synth, marimba, vibraphone or plucked strings)
    const sq = use('seq');
    if (sq) {
      const r = R('seq', 'chords'), inst = r.pick(sq.inst), triple = meter !== 4;
      const makeCell = () => { const n = triple ? r.pick([6, 12, 6]) : r.pick([8, 16, 16, 6, 12]); const out = []; let c = r.int(0, 2); for (let i = 0; i < n; i++) { out.push({ c, on: i === 0 || r.chance(0.86), a: i % 4 === 0 ? 1 : r.range(0.5, 0.85) }); c = clamp(c + r.pick([-2, -1, 1, 1, 2, 3, -3]), 0, 5); } return out; };
      const cells = [makeCell(), makeCell()], base = inst === 'seq' ? r.pick([48, 53, 60]) : inst === 'c_pizz' ? 48 : 55, fast = inst === 'seq' || r.chance(0.4), sub = K.bpm > 118 && !triple ? 0.5 : fast ? 0.25 : 0.5;
      const play = (cell, off, gain, oct, from, pan) => {
        let i = 0;
        for (let b = off; b < beats - 1e-6; b += sub, i++) {
          const g = segAt(b), s = g.sec, I = Iat(b);
          if (I < from || (s.type === 'outro' && b > endOf(s) - bpb)) continue;
          const c = cell[i % cell.length];
          if (!c.on || (I < 0.3 && sub === 0.25 && i % 2)) continue;
          const pool = [], pcs = [g.triad[0], g.triad[2], g.triad[0], g.pcs[3] != null ? g.pcs[3] : g.triad[1], g.triad[1], g.triad[2]];
          let m = base + oct; for (const pc of pcs) { m = near(pc, m); pool.push(m); m++; }
          mark(r, 'seq' + gain + '/' + i);
          add('chords', inst, b, b + sub * 0.95, Math.min(pool[c.c], 92), sq.g * gain * (0.42 + 0.5 * I) * c.a, { br: I < 0.35 ? 0 : I < 0.68 ? 1 : 2, dt: inst === 'seq' ? 0 : r.gauss() * 0.005, div: pan });
        }
      };
      play(cells[0], 0, 1, 0, sq.th, 0);
      // a second pattern of another length drifts against the first
      if (sq.two && r.chance(0.8)) play(cells[1], 0, 0.72, inst === 'c_marimba' ? -12 : 12, 0.5, 1);
    }

    // ---------------- clock ticks
    const tk = use('tick');
    if (tk) {
      const r = R('tick', 'drums'), step = r.pick([1, 0.5, 1]), len = meter === 6 ? 1.5 : 1;
      for (let b = 0, i = 0; b < beats - 0.01; b += meter === 6 ? 0.5 : step, i++) {
        const I = Iat(b);
        if (I < tk.th || I > 0.8 || segAt(b).sec.type === 'outro') continue;
        D('tick', b, 0.3 * (b % len === 0 ? 1 : 0.6) * (0.7 + 0.5 * I), { m: i % 2 });
      }
      if (tk.rush) for (const s of sections) if (s.tag === 'P') for (let b = (s.start + Math.floor(s.bars / 2)) * bpb + step / 2; b < endOf(s); b += step) D('tick', b, 0.24, { m: 1 }); // time is running out
    }

    // ---------------- a climb: trembling strings that go up one step at a time through a build-up
    const cb = use('climb');
    if (cb) for (const s of sections) {
      if (s.tag !== 'P') continue;
      const r = R('climb' + s.occ, 'chords'), len = s.bars * bpb, n = clamp(Math.round(len / (meter === 4 ? 2 : 1.5)), 3, 8), step = len / n, top = near(segAt(s.start * bpb + len - 0.1).triad[r.int(0, 2)], 76), two = r.chance(0.6), way = [top];
      for (let m = top - 1; way.length < n; m--) if (segAt(s.start * bpb).scale.includes(mod12(m))) way.unshift(m);
      way.forEach((m, i) => { const b = s.start * bpb + i * step, v = cb.g * lerp(0.45, 1, i / (n - 1)); add('chords', 'c_trem', b, b + step, m, v, { keep: true, atk: 0.12, over: 0.12, leg: i > 0, div: 0 }); if (two) add('chords', 'c_trem', b, b + step, m - 12, v * 0.8, { keep: true, atk: 0.12, over: 0.12, leg: i > 0, div: 1 }); });
    }

    // ---------------- drone: the key note, held under everything
    const dr = use('drone');
    const drPart = cx.bass === 'none' ? 'bass' : 'extras'; // where nothing else plays the bass, the drone is the bass
    const drWay = again.bass && drPart === 'bass' ? R('drone', 'bass').pick(['fifth', 'swells', 'both']) : ''; // other takes of a drone that is the bass
    if (dr) for (const s of sections) {
      const m = near(mod12(keyPc + s.shift), 33), g = dr.g * (s.type === 'B' ? 0.8 : 1);
      for (const [b0, b1, I] of stretches(s)) {
        if (drWay === 'swells' || drWay === 'both') for (let b = b0; b < b1; b += 4 * bpb) add(drPart, 'drone', b, Math.min(b1, b + 4 * bpb), m, g * (0.55 + 0.45 * I), { atk: 1.2, over: 1.2 });
        else add(drPart, 'drone', b0, b1, m, g * (0.55 + 0.45 * I), { atk: 2.2, over: 1.6 });
        if (drWay === 'fifth' || drWay === 'both') add(drPart, 'drone', b0, b1, m + 7, g * 0.45 * (0.5 + 0.5 * I), { atk: 3.4, over: 1.6 });
        if (I > 0.4) add(drPart, 'drone', b0, b1, m + 12, g * 0.6 * (0.5 + 0.5 * I), { atk: 3, over: 1.6 });
      }
    }

    // ---------------- held chords: synth pad, organ or choir
    const voiced = (g, center, n) => T.voiceChord(n > 3 ? g.pcs : g.triad, center, null, n);
    function held(x, inst, center, n, from, part) {
      for (const g of segs) {
        const I = Iat(g.b + 0.01);
        if (I < from) continue;
        const v = voiced(g, center, n);
        v.forEach((m, k) => add(part, inst, g.b, holds(g), m, x.g * (0.42 + 0.58 * I) * (k === 0 ? 1 : 0.88), { atk: lerp(1.1, 0.25, I), over: 0.5, dt: k * 0.012, x: inst === 'choir' ? [[0, 0.8], [0.5, 1.05], [1, 0.85]] : null }));
        if (inst === 'c_organ' && I > 0.55) { add(part, inst, g.b, holds(g), near(g.root, 36), x.g * 0.9 * I, { atk: 0.15, over: 0.2 }); if (I > 0.75) v.forEach((m) => m + 12 <= 88 && add(part, inst, g.b, holds(g), m + 12, x.g * 0.6 * I, { atk: 0.2, over: 0.2 })); }
      }
    }
    const pd = use('pad'), first = pd && r0.pick(pd.inst), padInst = pd && again.extras ? R('pad', 'extras').pick(pd.inst) : first;
    if (pd) held(pd, padInst, padInst === 'choir' ? 62 : 60, 4, pd.th, 'extras');
    const ch = use('choir');
    if (ch && padInst !== 'choir') held(ch, 'choir', 65, 3, ch.th, 'chords');

    // ---------------- bass: synth, walking double bass or plucked
    const rB = R('bass3', 'bass'), sb = use('sbass');
    if (sb) {
      const cell = rB.pick(meter === 4 ? [[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], [0, 0.75, 1.5, 2, 2.75, 3.5], [0, 1.5, 2.5, 3], [0, 0.5, 1.5, 2, 2.5, 3.5]] : [[0, 0.5, 1, 1.5, 2, 2.5], [0, 1, 1.5, 2.5], [0, 1.5]]);
      const jump = rB.pick([0, 0, 12]), sus = sb.hold || rB.chance(0.15);
      for (const g of segs) {
        const s = g.sec, m = g.bm < 29 ? g.bm + 12 : g.bm;
        if (s.type === 'outro' || Iat(g.b) < sb.th) continue;
        if (sus) { add('bass', 'sbass', g.b, holds(g), m, sb.g * dyn(g.b) * 0.9, { br: Iat(g.b) > 0.7 ? 1 : 0 }); continue; }
        for (let b = Math.ceil(g.b / bpb - 1e-6) * bpb - (g.b % bpb ? bpb : 0); b < holds(g) - 1e-6; b += bpb) cell.forEach((q, i) => {
          const at = b + q, I = Iat(at);
          if (at < g.b - 1e-6 || at >= holds(g) - 1e-6) return;
          const nx = i + 1 < cell.length ? cell[i + 1] : bpb;
          add('bass', 'sbass', at, at + (nx - q) * 0.86, m + (i && i % 3 === 2 ? jump : 0), sb.g * (0.45 + 0.55 * I) * (i === 0 ? 1 : 0.82), { br: I > 0.7 ? 1 : 0 });
        });
      }
    }
    if (cx.bass === 'upright' || cx.bass === 'pizz') {
      const walk = cx.swing ? rB.pick(['walk', 'walk', 'two']) : 'two', inst = cx.bass === 'pizz' && rB.chance(0.5) ? 'c_pizz' : 'upright', lo = inst === 'c_pizz' ? 36 : 28;
      for (const g of segs) {
        const s = g.sec, nx = after(g), I = Iat(g.b);
        mark(rB, 'walk' + g.b);
        if (I < 0.14 || (s.type === 'intro' && I < 0.2)) continue;
        let m = near(g.root, lo + (g.i % 2 ? 2 : 0)); if (m > lo + 14) m -= 12;
        const busy = walk === 'walk' && I > 0.3 && s.type !== 'C' && meter === 4, step = busy ? 1 : meter === 4 ? 2 : meter === 6 ? 1.5 : 3;
        let last = m;
        for (let b = g.b, i = 0; b < holds(g) - 1e-6; b += step, i++) {
          let q = m;
          if (i > 0) {
            const end = b + step >= holds(g) - 1e-6 && nx && busy;
            if (end) { const to = near(nx.root, lo + (nx.i % 2 ? 2 : 0)); q = (to > lo + 14 ? to - 12 : to) + (rB.chance(0.5) ? 1 : -1); } // slide in from a semitone away
            else if (busy) { const opts = []; for (let x = Math.max(lo, last - 5); x <= last + 5; x++) if (x !== last && g.scale.includes(mod12(x))) opts.push(x); const good = opts.filter((x) => (i % 2 ? true : g.pcs.includes(mod12(x))) && Math.abs(x - last) <= 5); q = rB.pick(good.length ? good : opts); }
            else q = i % 2 ? near(g.triad[2], lo) : m;
          }
          last = q = Math.max(lo, q);
          add('bass', inst, b, b + step * (busy ? 0.92 : 0.8), q, (0.5 + 0.35 * I) * (i % 2 ? 0.88 : 1), { dt: rB.gauss() * 0.008 });
        }
      }
    }

    // ---------------- short brass chords with their own rhythm
    const st = use('stabs');
    if (st) {
      const r = R('stabs', 'chords'), roles = ROLES[meter], n = roles.six.length, unit = bpb / n;
      const pat = [0, 1].map(() => [0, ...r.pick([[roles.sync[0], roles.sync[2]], [roles.sync[1]], [roles.sync[1], roles.sync[3]], [roles.sync[0]]])]);
      for (let k = 0; k < bars; k++) {
        const b0 = k * bpb, I = Iat(b0), s = segAt(b0).sec;
        mark(r, 'stab' + k);
        if (I < st.th || (s.type !== 'B' && !(s.flat && (s.tag === 'I' || s.way === 'riff')) && !(more(b0) > 0 && I > 0.72))) continue;
        for (const q of pat[k % 2]) {
          const b = b0 + q * unit, g = segAt(b), v = st.g * (0.35 + 0.55 * I) * (q ? 0.86 : 1);
          [near(g.root, 41), near(g.root, 53), ...voiced(g, 64, 3)].forEach((m) => add('chords', 'c_stac', b, b + 0.4, m, v, { dt: r.gauss() * 0.005 }));
        }
      }
    }

    // ---------------- the big low blast of film trailers
    const br = use('braam');
    if (br) for (const s of sections) {
      if (s.tag === 'Z') continue;
      for (let k = 0; k < s.bars; k += 4) { const b = (s.start + k) * bpb, g = segAt(b), I = force(s, b); if (I < br.th || (s.type !== 'B' && !(more(b) > 0 && I > 0.75))) continue; add('bass', 'braam', b, b + bpb * 1.6, near(g.root, 33), 0.62 * I * (k ? 0.8 : 1), {}); }
      for (const c of climbs) if (c.s === s && (c.b / bpb - s.start) % 4 && c.up >= 0.25 && force(s, c.b) >= Math.max(br.th, 0.7)) add('bass', 'braam', c.b, c.b + bpb * 1.6, near(segAt(c.b).root, 33), 0.62 * force(s, c.b), {});
    }

    // ---------------- rushing scales that lead into a big moment
    if (use('runs')) for (const s of sections) {
      const gap = sections[s.index - 1] && sections[s.index - 1].tag === 'Z' ? sections[s.index - 1] : null, p = sections[s.index - (gap ? 2 : 1)]; // before a pause they run up to the pause
      mark(r0, 'run' + s.index); const sI = opens(s);
      if (!p || sI < 0.55 || sI < closes(p) + 0.05) continue;
      const b1 = (gap || s).start * bpb, span = meter === 4 ? 2 : 1.5, sub = K.bpm > 112 ? 0.5 : 0.25, n = Math.round(span / sub), g = segAt(b1 - 0.1), notes = [];
      for (let m = near(segAt(b1).triad[r0.int(0, 2)], 79) - 1; notes.length < n; m--) if (g.scale.includes(mod12(m))) notes.unshift(m);
      notes.forEach((m, i) => { const b = b1 - span + i * sub, v = 0.32 + 0.4 * sI * (i / n); add('chords', 'c_spic', b, b + sub, m, v, { keep: true }); add('chords', 'c_spic', b, b + sub, m - 12, v * 0.8, { keep: true }); });
    }

    // ---------------- horror: rubbing semitones, bowed metal, single low piano notes
    const cl = use('cluster');
    if (cl) {
      const r = R('cluster', 'chords');
      for (const s of sections) for (let k = 0; k < s.bars; k += 2) {
        const b = (s.start + k) * bpb, I = force(s, b); mark(r, 'cluster' + b);
        if (I < cl.th || r.chance(0.3)) continue;
        const len = Math.min(2, s.bars - k) * bpb, g = segAt(b), m0 = near(g.pcs[r.int(0, 2)], r.pick([68, 74, 79]));
        [0, 1, r.pick([2, 6])].forEach((d, i) => add('chords', 'c_trem', b, b + len, m0 + d, cl.g * (0.35 + 0.6 * Iat(b)), { keep: true, atk: len * 0.2, over: 0.4, x: [[0, 0.5], [0.8, 1.15], [1, 0.4]], div: i % 2 }));
        if (r.chance(0.35)) D('bowcym', b, 0.4 + 0.3 * I);
      }
    }
    if (use('lowpiano')) { const r = R('lowpiano', 'chords'); for (let k = 0; k < bars; k += r.pick([2, 4, 3])) { const b = k * bpb, g = segAt(b); [near(g.root, 24), near(g.root, 36)].forEach((m) => add('chords', 'c_piano', b, b + bpb * 1.5, m, 0.4 + 0.35 * Iat(b), { ring: 3 })); } }
    // slow bell strokes
    if (use('tolls')) sections.forEach((s) => { if (s.type === 'outro') return; for (let k = 0; k < s.bars; k += 4) { const b = (s.start + k) * bpb, I = force(s, b); if (I >= 0.15) add('extras', 'c_bells', b, b + 4, near(segAt(b).root, 60), 0.3 + 0.3 * I, { ring: 4 }); } });

    // ---------------- drum kit
    const kitName = R('kit').pick(cx.kit || ['none']);
    const rK = R('groove', 'drums'), roles = ROLES[meter], n = roles.six.length, unit = bpb / n;
    const voices = KITS[kitName].filter((v) => rK.chance(v[7])).map(([inst, must, pool, lo, hi, v, th]) => {
      const order = () => { const a = roles[pool].filter((x) => !roles[must].includes(x)); for (let i = a.length - 1; i > 0; i--) { const j = rK.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const one = order(), two = rK.chance(0.6) ? one.slice(0, 1).concat(order().filter((x) => x !== one[0])) : one;
      return { inst, must: roles[must], pools: [one, two], lo, hi, v, th };
    });
    for (let k = 0; k < bars; k++) {
      const b0 = k * bpb, I = Iat(b0), s = segAt(b0 + 0.01).sec, inS = k - s.start, nx = sections[s.index + 1];
      if (s.type === 'outro' && inS >= s.bars - 1) continue;
      const hush = inS === s.bars - 1 && nx && opens(nx) > closes(s) + 0.12 && pal.breath;
      const turn = inS % 4 === 3; // every fourth bar answers the three before it
      for (const x of voices) {
        mark(rK, 'kit' + k + '/' + voices.indexOf(x));
        if (I < x.th) continue;
        if (x.inst === 'heart') { const u = meter === 6 ? 1.5 : meter === 3 ? 3 : 2; for (let b = b0; b < b0 + bpb - 0.01; b += u) { if (turn && b > b0 + 0.01) break; D('skick', b, x.v * (0.35 + 0.5 * I)); D('skick', b + 0.3 / K.beatSec, x.v * (0.22 + 0.4 * I)); } continue; }
        const extra = x.pools[inS % 2].slice(0, Math.round(lerp(x.lo, x.hi, clamp((I - x.th) / (1 - x.th), 0, 1))));
        const more = x.pools[0].concat(roles.sync).filter((q) => !x.must.includes(q) && !extra.includes(q));
        if (more.length && (turn ? rK.chance(0.7) : rK.chance(0.12))) extra.push(more[rK.int(0, more.length - 1)]);
        for (const [set, ghost] of [[x.must, 1], [extra, 0.66]]) for (const q of set) {
          if (hush && q >= n * 0.5) continue;
          D(x.inst, b0 + q * unit, x.v * (0.42 + 0.58 * I) * ghost * (q % 4 === 0 ? 1 : 0.86) * (0.9 + 0.2 * rK.float()));
        }
      }
      // a short fill into the next chapter
      if (voices.length && cx.perc < 2 && inS === s.bars - 1 && nx && !hush && I > 0.35) { const f = voices[Math.min(1, voices.length - 1)]; if (f.inst !== 'heart') for (let q = n - (n > 12 ? 4 : 3); q < n; q++) D(f.inst, b0 + q * unit, 0.3 + 0.3 * I + 0.05 * (q - n + 4)); }
    }
    return { kit: kitName };
  }

  // ------------------------------------------------------------------ arranging: the chords make room for the tune
  const GROUP = { c_vc: 'bed', c_vla: 'bed', c_vln: 'bed', c_trem: 'bed', c_spic: 'ost', c_horn: 'brass', c_low: 'brass', c_stac: 'stab', choir: 'choir', seq: 'seq' };
  const LOWEST = { c_vln: 55, c_vla: 48, c_vc: 38, c_horn: 45, choir: 52, seq: 45, c_vibes: 53, c_marimba: 45, c_zither: 45, c_organ: 43, guitar: 43, sigp: 60, c_stac: 45 };
  const LOWD = new Set(['gran', 'giant', 'tom', 'skick', 'frame', 'timp', 'darlo']), HIGHD = new Set(['shat', 'shake', 'tick', 'tamb', 'ride', 'cym', 'sleigh', 'bowcym']);
  /** Goes over the finished score: fewer chord instruments at a time, none in the melody's way, no rubbing notes. */
  function arrange(K) {
    const { ev, line, tb, segAt, sections, cx, R, beats, accInst, drawn, force, marks } = K, r = R('arrange');
    const end = tb(beats) - 0.02, mel = line.map((n) => ({ a: tb(n.b), z: tb(n.b + n.d), m: n.m }));
    const beatOf = (t) => { let lo = 0, hi = beats; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (tb(m) <= t) lo = m; else hi = m; } return lo; };
    const groupOf = (e) => (e.inst === accInst ? 'acc' : GROUP[e.inst] || 'seq');
    // 1. who plays: two chord instruments in quiet chapters, up to four in the biggest ones
    const driven = cx.perc === 3, order = driven ? ['ost', 'brass', 'bed', 'seq', 'stab', 'choir', 'acc'] : ['acc', 'bed', 'seq', 'ost', 'choir', 'brass', 'stab'];
    if (r.chance(0.4)) order.unshift(...order.splice(1, 1));
    if (!driven && r.chance(0.5)) { const c = order.indexOf('choir'); order.splice(3, 0, ...order.splice(c, 1)); }
    const dead = new Set();
    sections.forEach((s, i) => {
      const a = i ? s.time - 0.06 : -1, z = i + 1 < sections.length ? sections[i + 1].time - 0.06 : end;
      const here = ev.filter((e) => e.part === 'chords' && !e.keep && e.t >= a && e.t < z);
      const seats = (I) => (I < 0.4 ? 2 : I < 0.78 ? 3 : 4), of = (list) => { const n = {}; for (const e of list) n[groupOf(e)] = 1; return n; };
      const mine = order.filter((g) => of(here)[g]).slice(0, seats(s.I)), cast = marks ? marks.keep('cast' + i, mine) : mine;
      if (!drawn) { for (const e of here) if (!cast.includes(groupOf(e))) dead.add(e); return; }
      // with an energy curve: bars that were left alone keep their players, stronger ones add some to them, weaker ones send some home
      for (let k = 0, from = 0; k < s.bars; k++) {
        const bar = s.start + k, d = drawn[bar]; if (k + 1 < s.bars && drawn[bar + 1] === d) continue;
        const t0 = from ? tb((s.start + from) * K.bpb) - 0.06 : a, t1 = k + 1 < s.bars ? tb((bar + 1) * K.bpb) - 0.06 : z, now = here.filter((e) => e.t >= t0 && e.t < t1), n = of(now), max = seats(force(s, bar * K.bpb));
        const who = !d ? cast : (d > 0 ? cast.concat(order.filter((g) => !cast.includes(g))) : order.filter((g) => cast.includes(g))).filter((g) => n[g]).slice(0, max);
        for (const e of now) if (!who.includes(groupOf(e))) dead.add(e);
        from = k + 1;
      }
    });
    // 2. note by note, against the melody sounding at that moment
    for (const e of ev) {
      if (dead.has(e) || e.keep || e.t >= end || (e.part !== 'chords' && e.part !== 'extras') || !Number.isFinite(e.m) || e.inst === 'drone' || e.inst === 'c_bells' || e.inst === 'revpiano') continue;
      const d = Math.max(0.1, e.d), over = [];
      for (const n of mel) { const o = Math.min(n.z, e.t + d) - Math.max(n.a, e.t); if (o > 0.03) over.push([n, o]); }
      if (!over.length) continue;
      const share = (f) => over.reduce((s, [n, o]) => s + (f(n) ? o : 0), 0) / d;
      const near = (m) => share((n) => m >= n.m - 2 && m <= n.m + 6), rub = (m) => share((n) => { const q = mod12(m - n.m); return q === 1 || q === 11; });
      const low = LOWEST[e.inst] || 45;
      if (near(e.m) > 0.3) { if (e.m - 12 >= low && near(e.m - 12) < 0.2) e.m -= 12; else e.v *= 0.6; } else if (share((n) => e.m > n.m) > 0.5) e.v *= 0.82;
      if (rub(e.m) > 0.22) {
        const g = segAt(beatOf(e.t + 0.03)); let best = null, bc = 9;
        for (let m = Math.max(low, e.m - 5); m <= e.m + 4; m++) if (g.triad.includes(mod12(m)) && rub(m) < 0.1) { const c = Math.abs(m - e.m) + near(m) * 6; if (c < bc) { bc = c; best = m; } }
        if (best === null) { dead.add(e); continue; }
        e.m = best;
      }
      if (e.part !== 'chords') continue;
      e.v *= 1 - 0.14 * Math.min(1, share(() => true)); // a little softer whenever the tune is playing
      // the accompaniment answers the tune instead of striking with it
      if (e.inst === accInst && e.d > 0 && over.some(([n]) => Math.abs(n.a - e.t) < 0.05)) { const b = beatOf(e.t + 0.02), q = b / K.bpb; if (Math.abs(q - Math.round(q)) > 0.04 && (marks ? marks.luck(r, 'answers' + e.inst + e.t.toFixed(3) + e.m) < 0.5 : r.chance(0.5))) dead.add(e); }
    }
    // the texture sits under the tune, so it gives way sooner than the chords do
    // (the drone stays: the key note underneath is what makes darker scales sound dark)
    for (const e of ev) {
      if (e.part !== 'extras' || dead.has(e) || e.t >= end || !['tex', 'pad', 'choir', 'c_organ'].includes(e.inst)) continue;
      let rub = 0; for (const n of mel) { const q = mod12(e.m - n.m); if (q === 1 || q === 11) rub += Math.max(0, Math.min(n.z, e.t + e.d) - Math.max(n.a, e.t)); }
      if (rub > e.d * 0.3 || rub > 1) dead.add(e); else if (rub > e.d * 0.08) e.v *= 0.5;
    }
    // the second melody stays below the first
    for (const e of ev) {
      if (!e.ctr || e.t >= end) continue;
      const n = mel.find((x) => x.a <= e.t + 0.04 && x.z > e.t + 0.04);
      if (n && e.m > n.m) { if (e.m - 12 >= e.ctr) e.m -= 12; else e.v *= 0.6; }
    }
    // drums: at any instant at most four sounds, no more than two of them low, middle or high, the strongest first
    const hits = [];
    for (const e of ev.filter((x) => x.part === 'drums' && !x.land && x.t < end).sort((a, b) => a.t - b.t)) { const h = hits[hits.length - 1]; if (h && e.t - h[0].t < 0.045) h.push(e); else hits.push([e]); }
    for (const list of hits) {
      const n = {}, was = new Set(); let all = 0;
      for (const e of list.sort((a, b) => b.v - a.v)) { const b = LOWD.has(e.inst) ? 'low' : HIGHD.has(e.inst) ? 'high' : 'mid'; if (was.has(e.inst) || (n[b] || 0) >= 2 || all >= 4) dead.add(e); else { n[b] = (n[b] || 0) + 1; all++; } was.add(e.inst); }
    }
    // the trailer blast ends with its chord
    for (const e of ev) if (e.inst === 'braam') { const g = segAt(beatOf(e.t + 0.05)); let z = tb(g.b + g.d); if (z - e.t < 1.2) z = e.t + 1.2; e.d = Math.min(e.d, z - e.t); }
    // one bass at a time: the blast replaces the synth bass, and the sub only helps where no synth bass plays
    const low = ev.filter((e) => e.part === 'bass' && e.t < end), hitsWith = (e, id, share) => low.reduce((s, x) => s + (x.inst === id ? Math.max(0, Math.min(x.t + x.d, e.t + e.d) - Math.max(x.t, e.t)) : 0), 0) > e.d * share;
    for (const e of low) if ((e.inst === 'sbass' && hitsWith(e, 'braam', 0.3)) || (e.inst === 'c_sub' && (hitsWith(e, 'sbass', 0.3) || hitsWith(e, 'braam', 0.3)))) dead.add(e);
    // 3. moved notes may now double each other, or sit a semitone apart
    const seen = new Map(), slot = (e) => Math.round(e.t * 12);
    for (const e of ev) {
      if (e.part !== 'chords' || dead.has(e) || e.keep || e.t >= end) continue;
      const k = slot(e), here = seen.get(k) || [];
      if (here.some((x) => x.inst === e.inst && x.m === e.m) || (e.inst !== 'c_spic' && here.some((x) => Math.abs(x.m - e.m) === 1))) { dead.add(e); continue; }
      here.push(e); seen.set(k, here);
    }
    return ev.filter((e) => !dead.has(e));
  }

  // ------------------------------------------------------------------ tags for browsing
  // [genres, moods in minor or major alike, extra mood in minor, extra mood in major]
  const TAGS = [
    [['Emotional', 'Post-classical', 'Drama'], ['Sentimental', 'Thoughtful'], 'Sad', 'Hopeful'],
    [['Ambient', 'Post-classical'], ['Relaxed', 'Thoughtful'], 'Melancholic', 'Dreamy'],
    [['Build', 'Corporate', 'Orchestral'], ['Hopeful', 'Determined'], 'Resolute', 'Uplifting'],
    [['Acoustic', 'Drama'], ['Sentimental', 'Sad'], 'Melancholic', 'Thoughtful'],
    [['Epic', 'Orchestral', 'Build'], ['Epic', 'Powerful'], 'Intense', 'Uplifting'],
    [['Classical', 'Chamber', 'Drama'], ['Elegant', 'Poignant'], 'Melancholic', 'Sentimental'],
    [['Beautiful', 'Orchestral', 'Fantasy'], ['Dreamy', 'Hopeful'], 'Mysterious', 'Uplifting'],
    [['Drama', 'Orchestral', 'Tragedy'], ['Dark', 'Serious'], 'Ominous', 'Tense'],
    [['Suspense', 'Crime', 'Pulses'], ['Suspenseful', 'Tense'], 'Anxious', 'Restless'],
    [['Action', 'Chase', 'Orchestral hybrid'], ['Intense', 'Energetic'], 'Restless', 'Determined'],
    [['Mystery', 'Fantasy', 'Suspense'], ['Mysterious', 'Thoughtful'], 'Eerie', 'Dreamy'],
    [['Crime', 'Noir', 'Mystery'], ['Mysterious', 'Laid back'], 'Dark', 'Elegant'],
    [['Horror', 'Supernatural', 'Suspense'], ['Eerie', 'Menacing'], 'Ominous', 'Tense'],
    [['Dark ambient', 'Drone', 'Ambient'], ['Dark', 'Eerie'], 'Ominous', 'Mysterious'],
    [['Pulses', 'Electronic', 'Suspense'], ['Determined', 'Restless'], 'Tense', 'Hopeful'],
    [['Trailer', 'Orchestral hybrid', 'Epic'], ['Epic', 'Powerful'], 'Menacing', 'Determined'],
    [['Tragedy', 'Drama', 'Classical'], ['Sad', 'Poignant'], 'Melancholic', 'Sentimental'],
    [['Main title', 'Orchestral', 'Adventure'], ['Resolute', 'Powerful'], 'Determined', 'Uplifting'],
    [['Adventure', 'Orchestral', 'Fantasy'], ['Energetic', 'Hopeful'], 'Determined', 'Uplifting'],
    [['Minimalism', 'Post-classical', 'Corporate'], ['Thoughtful', 'Determined'], 'Restless', 'Hopeful'],
    [['Western', 'Acoustic', 'Adventure'], ['Resolute', 'Laid back'], 'Tense', 'Determined'],
    [['Comedy', 'Children’s', 'Classical'], ['Quirky', 'Playful'], 'Mysterious', 'Happy'],
    [['Sci-fi', 'Electronic', 'Ambient'], ['Dreamy', 'Mysterious'], 'Serious', 'Hopeful'],
    [['World', 'Adventure', 'Mystery'], ['Mysterious', 'Restless'], 'Dark', 'Energetic'],
  ];
  const WOODS = ['c_flute', 'c_oboe', 'c_clar', 'c_bsn'];
  // [label, sounds, how many notes make it count]
  const INSTR = [
    ['Strings', ['c_vln', 'c_vla', 'c_vc', 'c_trem', 'c_spic'], 12], ['Solo violin', ['c_solo'], 8], ['Piano', ['c_piano'], 24], ['Brass', ['c_horn', 'c_low', 'c_tpt', 'c_stac'], 12], ['French horn', ['c_horn'], 10], ['Trumpet', ['c_tpt'], 6],
    ['Woodwinds', WOODS, 10], ['Flute', ['c_flute'], 8], ['Saxophone', ['c_sax'], 6], ['Harmonica', ['c_harm'], 6], ['Guitar', ['guitar', 'g_ag', 'g_nyl', 'g_eg', 'g_jg', 'g_dg'], 12], ['Harp', ['c_harp'], 20], ['Harpsichord', ['c_hpsi'], 16], ['Zither', ['c_zither'], 10],
    ['Mallets', ['c_marimba', 'c_vibes', 'c_xylo', 'c_chime'], 14], ['Pizzicato', ['c_pizz'], 20], ['Organ', ['c_organ', 'org'], 8], ['Choir', ['choir'], 8], ['Bells', ['c_bells', 'sigp'], 6],
    ['Taiko & big drums', ['giant', 'tom', 'gran'], 16], ['Hand drums', ['darlo', 'darhi', 'frame', 'framem', 'conga'], 16], ['Snare', ['snr'], 16], ['Metal percussion', ['anvil', 'brake'], 5], ['Electronic drums', ['skick', 'ssnr', 'shat'], 20],
    ['Synth bass', ['sbass', 'braam', 'rbass', 'fmb', 'reese', 'dbass', 'acid'], 8], ['808 bass', ['b808', 'logd'], 8], ['Electric bass', ['g_ebass'], 8],
    ['Electric piano', ['g_rho', 'fme'], 12], ['Acoustic guitar', ['g_ag', 'g_nyl'], 12], ['Electric guitar', ['g_eg', 'g_jg', 'g_dg'], 12], ['Ukulele', ['g_uke'], 12], ['Accordion', ['g_acc'], 8], ['Steel drum', ['g_steel'], 6],
    ['Kalimba & hang', ['g_kal', 'g_hang'], 8], ['Glockenspiel', ['g_glock'], 6], ['Whistle', ['g_oca'], 6], ['Vocal chops', ['vox'], 6], ['Drum kit', ['gsnare', 'lsnare', 'gxstick', 'lxstick', 'gride', 'gkick', 'sdn'], 10],
    ['Drum machine', ['k8', 'k8s', 'k9', 'khd', 'khs', 's8', 's9', 'str', 'h8', 'h9', 'kbm', 'kpn', 'snb', 'snc', 'h7'], 12], ['Claps & snaps', ['clp', 'clap', 'snp', 'cpb'], 8], ['Latin percussion', ['congh', 'congl', 'bongh', 'cowbell', 'agoh', 'guiro', 'claves', 'cajb', 'tkd', 'skr'], 12], ['Synth pulse', ['seq'], 24], ['Synth lead', ['slead', 'ssaw', 'pluck', 'splk', 'chip', 'dlead', 'rave'], 8], ['Synth pad', ['pad'], 6], ['Drone', ['drone'], 2], ['Double bass', ['upright', 'g_up'], 12],
    ['Distorted guitar', ['g_dg'], 12], ['Acid synth', ['acid'], 12],
  ];
  /** Genres, moods and instruments of a finished song. */
  function describe(song) {
    const st = song.style, t = st.genres ? [st.genres, st.moods, [], []] : TAGS[st.concept], n = {};
    for (const e of song.events) n[e.inst] = (n[e.inst] || 0) + 1;
    return { genres: t[0], moods: t[1].concat(song.minor ? t[2] : t[3]), inst: INSTR.filter(([, ids, min]) => ids.reduce((a, id) => a + (n[id] || 0), 0) >= min).map((x) => x[0]) };
  }
  /** A waveform drawn from the score (before any sound exists): how much is played, and how loudly. */
  function scoreWave(song, n) {
    const w = new Float64Array(n), d = song.duration, r = new RNG(song.seed, 'wf');
    for (const e of song.events) {
      const hit = e.part === 'drums', a = Math.floor((e.t / d) * n), b = hit ? a : Math.min(n - 1, Math.floor(((e.t + Math.min(e.d, 4)) / d) * n));
      for (let i = Math.max(0, a); i <= b && i < n; i++) w[i] += e.v * e.v * (hit ? 1.4 : 1);
    }
    const s = Array.from(w).sort((a, b) => a - b), top = s[Math.floor(n * 0.96)] || 1;
    return Array.from(w, (x) => clamp(Math.round(35 * Math.pow(x / top, 0.42) * r.range(0.8, 1)), 1, 35).toString(36)).join('');
  }

  MG.CINE = { SHAPES: MG.FORM.SHAPES, LEADS, WORDS, concept, layers, arrange, describe, scoreWave, KITS, TAGS, INSTRUMENTS: INSTR.map((x) => x[0]) };
})();
