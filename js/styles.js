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
      chords: ['strings'], pad: ['pad'], melody: ['horn', 'strlead'], arp: 'ostinato',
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
      drums: 'boombap', bass: ['pickbass', 'sub'], bassStyle: 'lofi', bassLow: 33,
      chords: ['ep', 'ep', 'piano'], pad: null, melody: ['piano', 'flute', 'bell', 'ep'], arp: null,
      melT: 'chill', melDensity: 0.65, melRest: 0.45,
      rev: { decay: 2.2, wet: 0.8 }, fx: [], vinyl: true, duck: 0.2,
    },
    upbeat: {
      name: 'Upbeat Vlog', icon: '🎉', color: '#f472b6',
      blurb: 'Bright, bouncy & feel-good',
      bpm: [108, 130], def: 120, swing: 0.5, tail: 2.4,
      keys: [0, 2, 4, 5, 7, 9],
      variants: [{ mode: 'ionian', minor: false, progs: POP_MAJOR }],
      drums: 'pop', bass: ['synthbass', 'pickbass'], bassStyle: 'pop', bassLow: 33,
      chords: ['piano', 'guitar'], pad: ['pad'], melody: ['pluck', 'bell', 'whistle', 'lead', 'marimba'], arp: 'synth',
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
      chords: ['piano'], pad: ['strings'], melody: ['piano', 'strlead', 'piano'], arp: 'harp',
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
      drums: 'tropical', bass: ['synthbass'], bassStyle: 'tropical', bassLow: 33,
      chords: ['guitar', 'guitar', 'pluck'], pad: ['pad'], melody: ['marimba', 'whistle', 'pluck', 'bell'], arp: 'marimba',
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
      chords: ['darkpad'], pad: null, melody: ['bell', 'piano'], arp: 'tick',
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
      chords: ['ep', 'piano', 'pad'], pad: null, melody: ['bell', 'piano', 'flute', 'lead'], arp: null,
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
      drums: 'corporate', bass: ['pickbass', 'synthbass'], bassStyle: 'corp', bassLow: 33,
      chords: ['piano'], pad: ['pad'], melody: ['bell', 'piano', 'pluck', 'marimba'], arp: 'mguitar',
      melT: 'corp', melDensity: 0.75, melRest: 0.1,
      rev: { decay: 2.4, wet: 0.8 }, fx: ['rev'], duck: 0.2,
    },
  };

  MG.STYLE_ORDER = ['upbeat', 'chill', 'epic', 'cinematic', 'travel', 'suspense', 'hiphop', 'corporate'];

  MG.NAME_WORDS = {
    epic: [['Rising', 'Endless', 'Northern', 'Distant', 'Brave', 'Iron', 'Wild', 'Last'], ['Summit', 'Horizon', 'Frontier', 'Odyssey', 'Kingdom', 'Ascent', 'Voyage', 'Skies']],
    chill: [['Rainy', 'Sleepy', 'Late Night', 'Cozy', 'Soft', 'Hazy', 'Quiet', 'Lazy'], ['Window', 'Tapes', 'Afternoon', 'Coffee', 'Notebook', 'Clouds', 'Sunday', 'Streetlights']],
    upbeat: [['Sunny', 'Happy', 'Bright', 'Bouncy', 'Golden', 'Good', 'Fresh', 'Sweet'], ['Morning', 'Vibes', 'Day Out', 'Weekend', 'Smiles', 'Moments', 'Adventure', 'Days']],
    cinematic: [['Fading', 'Silent', 'Golden', 'Last', 'Distant', 'Gentle', 'Endless', 'Paper'], ['Memories', 'Light', 'Letters', 'Goodbye', 'Hope', 'Home', 'Dreams', 'Tides']],
    travel: [['Island', 'Coastal', 'Summer', 'Tropical', 'Wandering', 'Open', 'Salty', 'Sunset'], ['Roads', 'Breeze', 'Postcards', 'Escape', 'Getaway', 'Waves', 'Journey', 'Shores']],
    suspense: [['Hidden', 'Silent', 'Midnight', 'Cold', 'Shadow', 'Unseen', 'Broken', 'Dark'], ['Signals', 'Corridor', 'Witness', 'Protocol', 'Echoes', 'Trail', 'Hours', 'Files']],
    hiphop: [['Midnight', 'Concrete', 'City', 'Velvet', 'Smoke', 'Night', 'Late', 'Neon'], ['Drive', 'Blocks', 'Flow', 'Rooftop', 'Hustle', 'Lights', 'Cypher', 'Motion']],
    corporate: [['Bright', 'Bold', 'New', 'Clear', 'Forward', 'Smart', 'Big', 'Open'], ['Future', 'Ideas', 'Vision', 'Progress', 'Momentum', 'Growth', 'Steps', 'Horizons']],
  };
})();
