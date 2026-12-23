/* Recorder: plays the finished score with multi-layer recordings, an orchestral seating plan, a modelled hall, sounds
   designed for each track (granular textures and a bell voice), and masters to a real loudness target (LUFS).
   A song can be recorded in pieces, in any order, that fit together exactly; js/tape.js uses this to start playing at once.
   Everything it offers is in MG.audio at the bottom (WAV files are made in audio-out.js). */
(function () {
  'use strict';
  const MG = window.MG;
  const { RNG } = MG;
  const mtof = MG.T.mtof;
  const SR = 44100;
  const STEMS = MG.STEMS;
  // Level corrections (dB) for band songs, measured per instrument and role so that every sound sits at the loudness its job needs.
  const BAND_LV = {
    bass: { acid: 0, b808: -3, chip: 7.4, dbass: 2.5, fmb: 1, g_ebass: 6, g_up: 2.6, logd: -1.1, rbass: -0.6, reese: 12.2, sbass: 2.1 },
    chords: { c_low: 0.8, c_marimba: -4.6, c_piano: -5.2, c_pizz: -1, c_stac: -0.9, c_vibes: -3.8, c_vla: -3.4, c_vln: 0.1, chip: 5, choir: 4.9, fme: -3, g_acc: 4.6, g_ag: -0.4, g_dg: -1.5, g_eg: -0.5, g_glock: 1.9, g_hang: 0.6, g_jg: -2.9, g_kal: -0.9, g_nyl: -5.1, g_rho: -0.3, g_uke: -4.3, org: 13.5, pad: 6.4, rave: -3, seq: 2.3, sigp: -1.1, splk: -0.7, ssaw: 9 },
    drums: { agoh: 3, bongh: -3.1, cajb: -1.1, cajs: 0.4, clap: -0.7, claves: 3.7, clp: -0.1, congh: -0.9, congl: -1.7, cowbell: 6.3, frame: 0.6, gcrash: 0.2, ghat: 1, gkick: -0.6, gopen: 1.1, gride: 0.3, gsnare: 1.8, gtomh: -0.4, gtoml: 1.4, guiro: 2.9, gxstick: 0.8, h8: -0.1, h9: -0.2, k8: -0.5, k8s: 5, k9: 1.9, khd: 1.5, khs: 0, sdn: -1, lhat: -2.6, lkick: -1, lsnare: -0.3, lxstick: 3.3, o9: 2.5, rm: 5.2, s8: 1.5, s9: 1.1, shk: -2.5, snp: 1.7, str: -1.1, tambs: 1.6, tm9: 8.4, tri: 5.7, wood: 1.2, lopen: -1.9, lride: 0.3 },
    extras: { c_vln: 5.8, pluck: -3.7, rise: 8.3, seq: -1.4, sigp: 1.9, tex: 1.2 },
    melody: { c_bsn: 7.7, c_clar: 5.9, c_flute: 8.1, c_harm: 5.9, c_horn: 5.3, c_marimba: 0.5, c_piano: -0.9, c_sax: 3.8, c_solo: 4.1, c_tpt: 3.7, c_vc: 8, c_vibes: 2.5, c_vln: 8, c_xylo: 1, chip: 9.8, cow: 11.1, dlead: -0.8, g_acc: 9.6, g_dg: 6.5, g_eg: 5, g_glock: 4.6, g_hang: 2.7, g_jg: 2.8, g_kal: 4.9, g_oca: 8.5, g_rho: 4.9, g_steel: 3.5, org: 14.4, pluck: 1.1, rave: 1, sigp: 3.8, slead: 7.8, ssaw: 12, vox: -0.9 },
  };
  /* The tone of the finished song. It was set by measuring songs of every kind against the average of 772 number one singles
     (Pestana et al., AES 135, 2013): from there a little warmer and calmer, because this music sits under a voice or a picture.
     How open the top is depends on the kind of music (TONE in band-compose.js), and every style has its own small correction (tone.js). */
  const TONE = {
    3: [['highpass', 27, null, 0.7], ['lowshelf', 48, -3.5], ['peaking', 190, 1.4, 0.6], ['highshelf', 8500, 2]],
    4: [['highpass', 27, null, 0.7], ['lowshelf', 54, -7], ['peaking', 190, 0.8, 0.6]],
  };
  /* Songs since version 7 (song.heavy). Beats are felt below 100 Hz: against finished Afrobeats and hip-hop records ours had 4 dB too little there,
     5 dB too much around 500 Hz, and drums that were spread wide. So the deep end is no longer cut, the bass steps aside when the kick
     lands, and drums sit in the middle. The correction of each style is WEIGHTS in tone.js. */
  const TONE7 = { 3: [['highpass', 24, null, 0.7], ['peaking', 190, 2.6, 0.6], ['highshelf', 8500, 2]], 4: [['highpass', 23, null, 0.7], ['peaking', 170, 2, 0.8]] }; // the second one is the body of a song
  const AIR = { c_psalt: 1300, c_solovln: 2600, c_vla: 2600, g_eg: 2800 }; // textures made of these sounds hissed when they opened further, in Hz
  const HEAVY = {
    dkick: { hp: 22, eq: [['peaking', 320, -3, 0.9]] }, dsnare: { room: 0.17, eq: [['peaking', 200, 1.5, 0.9], ['highshelf', 6000, -2.5]] }, dhat: { pan: 0.1 }, dperc: { pan: -0.12 }, dcym: { pan: -0.08 },
    b808: { eq: [['peaking', 110, 2, 0.8]] }, g_ebass: { hp: 26, eq: [['lowshelf', 75, 3], ['peaking', 260, -2.5, 0.9], ['peaking', 900, 1, 0.8]] }, g_up: { hp: 28, eq: [['lowshelf', 80, 2.5], ['peaking', 240, -2.5, 0.9]] },
    rbass: { hp: 24 }, logd: { hp: 24 }, sbass: { hp: 25, eq: [['peaking', 270, -3, 0.9]] }, dbass: { hp: 25, eq: [['peaking', 290, -3, 0.9]] }, reese: { hp: 25, eq: [['peaking', 300, -3.5, 0.9]] }, fmb: { hp: 25 },
    // sharp ones: in a song with one of these playing the tune, it alone made 35 to 70% of everything above 5 kHz (a flute 1%). tune: how they are softened there
    c_harm: { g: -5, eq: [['peaking', 2400, -3, 0.9], ['highshelf', 3600, -11], ['highshelf', 6000, -7]] }, g_glock: { tune: [['highshelf', 4800, -7]], up: 1 },
    c_vln: { tune: [['peaking', 3000, -2.5, 0.8], ['highshelf', 4300, -6.5]], up: 1 }, c_solo: { tune: [['peaking', 3000, -2, 0.8], ['highshelf', 4300, -6.5]], up: 0.8 }, c_tpt: { tune: [['highshelf', 3400, -3]], up: 0.5 }, g_dg: { tune: [['peaking', 3200, -3, 0.8]], up: 0.4 },
  };
  const OPEN = { chords: 125, melody: 120 }; // since version 8: nothing but drums and bass in the deep end, in Hz
  const BAND_TRIM = { drums: 0, bass: 0, chords: -1.4, melody: 0.8, extras: 0 }; // the chords fill the middle, the tune stays 2 dB in front
  const db = (x) => Math.pow(10, x / 20);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // g: level (dB), pan, room / hall / echo: send levels, hp: low cut (Hz), eq: [type, Hz, dB, Q],
  // solo: one player (never blend two recordings of it), lead: start early so slow bows speak on the beat
  const EXTRA_UP = { 2: 2, 6: 3, 7: 1.5, 8: 2.5, 12: 1.5, 16: 3, 17: 3, 20: 1.5, 23: 4 }; // dB, orchestral concepts whose background got lost
  const INST = {
    c_vln: { pack: 'c_vln', g: -5, pan: -0.34, pan2: 0.22, room: 0.3, hall: 0.42, hp: 170, eq: [['peaking', 2600, -2.5, 0.9], ['highshelf', 5000, -3]], rel: 0.45, lead: 0.05 },
    c_vla: { pack: 'c_vla', g: -6, pan: 0.2, room: 0.3, hall: 0.42, hp: 120, eq: [], rel: 0.45, lead: 0.05 },
    c_vc: { pack: 'c_vc', g: -4.5, pan: 0.36, room: 0.28, hall: 0.36, hp: 60, eq: [['peaking', 280, -1, 1]], rel: 0.42, lead: 0.045 },
    c_cb: { pack: 'c_cb', g: -5, pan: 0.28, room: 0.18, hall: 0.16, hp: 34, eq: [['peaking', 220, -2.5, 0.9]], rel: 0.32, lead: 0.03 },
    c_trem: { pack: 'c_trem', g: -8, pan: -0.15, pan2: 0.3, room: 0.3, hall: 0.45, hp: 170, eq: [['highshelf', 7000, -1]], rel: 0.4, lead: 0.03 },
    c_solo: { pack: 'c_solovln', g: -5, pan: -0.06, room: 0.3, hall: 0.46, echo: 0.05, hp: 180, eq: [['peaking', 3000, -3.5, 1], ['highshelf', 5000, -4]], rel: 0.28, solo: true, lead: 0.035 },
    c_flute: { pack: 'c_flute', g: -7, pan: 0.08, room: 0.3, hall: 0.45, echo: 0.07, hp: 220, eq: [['highshelf', 8000, -1]], rel: 0.22, solo: true, lead: 0.03 },
    c_oboe: { pack: 'c_oboe', g: -8, pan: 0.12, room: 0.3, hall: 0.42, echo: 0.05, hp: 220, eq: [['peaking', 1400, -2, 1]], rel: 0.2, solo: true, lead: 0.025 },
    c_clar: { pack: 'c_clar', g: -6.5, pan: -0.12, room: 0.3, hall: 0.42, echo: 0.04, hp: 130, eq: [], rel: 0.24, solo: true, lead: 0.03 },
    c_horn: { pack: 'c_horn', g: -5.5, pan: -0.26, pan2: -0.4, room: 0.34, hall: 0.55, hp: 80, eq: [], rel: 0.32, solo: true, lead: 0.03 },
    c_low: { pack: 'c_low', g: -6.5, pan: 0.3, room: 0.3, hall: 0.42, hp: 38, eq: [['peaking', 250, -2, 1]], rel: 0.3, solo: true, lead: 0.03 },
    c_spic: { pack: 'c_spic', g: -7, pan: 0.05, room: 0.34, hall: 0.24, hp: 70, eq: [], hit: true },
    c_pizz: { pack: 'c_pizz', g: -5, pan: 0.05, room: 0.32, hall: 0.34, hp: 60, eq: [], hit: true },
    c_piano: { pack: 'c_piano', g: -3.5, pan: 0, room: 0.12, hall: 0.26, echo: 0.03, hp: 38, eq: [], hit: true, piano: true },
    c_chime: { pack: 'c_chime', g: -10, pan: 0.2, room: 0.15, hall: 0.6, echo: 0.2, hp: 250, eq: [], hit: true },
    c_bells: { pack: 'c_bells', g: -11, pan: -0.3, room: 0.2, hall: 0.6, hp: 150, eq: [], hit: true },
    harp: { pack: 'c_harp', g: -7, pan: -0.36, room: 0.25, hall: 0.42, echo: 0.05, hp: 70, eq: [], hit: true },
    guitar: { pack: 'g_ag', hit: true, g: -7, pan: 0.05, room: 0.25, hall: 0.26, echo: 0.04, hp: 80, eq: [['peaking', 240, -1, 1]], rel: 0.5 },
    sigp: { g: -13, pan: -0.18, room: 0.1, hall: 0.6, echo: 0.3, hp: 200, eq: [['highshelf', 4500, -4]] },
    tex: { g: -14, pan: 0, room: 0, hall: 0.45, echo: 0.05, hp: 190, eq: [['peaking', 700, -1.5, 0.7]] },
    revpiano: { g: -9, pan: 0, room: 0.1, hall: 0.6, hp: 160, eq: [] },
    c_sub: { g: -13, pan: 0, room: 0, hall: 0, hp: 26, eq: [] },
    // ---- solo winds, keys, plucked and tuned percussion
    c_tpt: { pack: 'c_tpt', g: -8, pan: 0.16, room: 0.34, hall: 0.48, echo: 0.04, hp: 140, eq: [['peaking', 2600, -3.5, 0.9], ['highshelf', 6000, -2]], rel: 0.24, solo: true, lead: 0.02 },
    c_bsn: { pack: 'c_bsn', g: -7, pan: 0.18, room: 0.3, hall: 0.36, hp: 60, eq: [['peaking', 500, -1.5, 1]], rel: 0.2, solo: true, lead: 0.025 },
    c_sax: { pack: 'c_sax', g: -7, pan: -0.05, room: 0.34, hall: 0.34, echo: 0.08, hp: 90, eq: [['peaking', 1200, -1.5, 1], ['highshelf', 6000, -1]], rel: 0.24, solo: true, lead: 0.03 },
    c_harm: { pack: 'c_harm', g: -8, pan: 0.06, room: 0.25, hall: 0.46, echo: 0.12, hp: 220, eq: [['peaking', 2400, -3, 0.9]], rel: 0.2, solo: true, lead: 0.02 },
    c_organ: { pack: 'c_organ', g: -10, pan: 0, room: 0.12, hall: 0.6, hp: 40, eq: [['peaking', 320, -2, 0.9], ['highshelf', 5000, -2]], rel: 0.4 },
    c_harp: { pack: 'c_harp', g: -7, pan: -0.36, room: 0.25, hall: 0.42, echo: 0.05, hp: 60, eq: [], hit: true },
    c_zither: { pack: 'c_zither', g: -7.5, pan: 0.14, room: 0.25, hall: 0.36, echo: 0.08, hp: 90, eq: [], hit: true },
    c_hpsi: { pack: 'c_hpsi', g: -11, pan: -0.14, room: 0.3, hall: 0.26, hp: 90, eq: [['highshelf', 6000, -2]], hit: true },
    c_vibes: { pack: 'c_vibes', g: -7, pan: 0.22, room: 0.2, hall: 0.4, echo: 0.06, hp: 120, eq: [], hit: true },
    c_marimba: { pack: 'c_marimba', g: -5.5, pan: -0.22, pan2: 0.3, room: 0.3, hall: 0.28, hp: 80, eq: [], hit: true },
    c_xylo: { pack: 'c_xylo', g: -11, pan: 0.2, room: 0.3, hall: 0.26, hp: 250, eq: [['highshelf', 7000, -2]], hit: true },
    c_stac: { pack: 'c_stac', g: -8, pan: 0.05, room: 0.4, hall: 0.36, hp: 60, eq: [['highshelf', 4000, -2]], hit: true },
    upright: { pack: 'g_up', hit: true, g: -4, pan: 0.04, room: 0.16, hall: 0.05, hp: 36, eq: [['peaking', 220, -2, 1]], rel: 0.12 },
    seq: { g: -13, pan: -0.24, pan2: 0.34, room: 0.05, hall: 0.16, echo: 0.22, hp: 110, eq: [] },
    sbass: { g: -11, pan: 0, room: 0, hall: 0.02, hp: 30, eq: [['peaking', 260, -2, 1]], rel: 0.1 },
    braam: { g: -8.5, pan: 0, room: 0.2, hall: 0.4, hp: 32, eq: [['peaking', 320, -2, 0.8]] },
    pad: { g: -13.5, pan: 0, room: 0, hall: 0.36, hp: 130, eq: [], rel: 0.9 },
    choir: { g: -10.5, pan: 0.04, room: 0.2, hall: 0.6, hp: 150, eq: [['peaking', 3000, -2.5, 1]], rel: 0.5 },
    drone: { g: -11, pan: 0, room: 0, hall: 0.3, hp: 30, eq: [['peaking', 250, -2, 0.8]], rel: 1.4 },
    slead: { g: -7, pan: 0.03, room: 0.05, hall: 0.4, echo: 0.24, hp: 160, eq: [['highshelf', 5000, -3]], rel: 0.35 },
    sperc: { g: -9.5, pan: 0, room: 0.06, hall: 0.06, hp: 28, eq: [] },
    perc2: { g: -7, pan: 0.1, room: 0.3, hall: 0.22, hp: 50, eq: [['highshelf', 7000, -2]] },
    // ---- band instruments
    g_ebass: { pack: 'g_ebass', g: -6, pan: 0, room: 0.03, hall: 0, hp: 32, eq: [['peaking', 240, -2, 1], ['peaking', 900, 1.5, 0.8]], hit: true },
    g_up: { pack: 'g_up', g: -5, pan: 0, room: 0.12, hall: 0.03, hp: 36, eq: [['peaking', 220, -2, 1]], hit: true },
    g_ag: { pack: 'g_ag', g: -7, pan: -0.28, pan2: 0.34, room: 0.16, hall: 0.12, hp: 95, eq: [['peaking', 230, -1.5, 1]], hit: true },
    // The electric guitars were recorded straight from the pickup at the bridge, which bites: their overtones around 2.5 kHz are as loud as
    // the note. eq is the amplifier and speaker they would be heard through; amp: where a lead rolls off in calm music, tone knob turned down.
    g_eg: { pack: 'g_eg', g: -7, pan: 0.32, pan2: -0.32, room: 0.14, hall: 0.16, echo: 0.08, hp: 90, eq: [['peaking', 210, 2, 0.8], ['peaking', 1450, -3, 1], ['peaking', 2600, -8, 0.7], ['lowpass', 4600, null, 0.6]], amp: 1800, hit: true },
    g_jg: { pack: 'g_jg', g: -7, pan: 0.22, room: 0.18, hall: 0.1, hp: 90, eq: [['peaking', 210, 1.5, 0.8], ['peaking', 2600, -6, 0.7], ['lowpass', 4000, null, 0.6]], amp: 1700, hit: true },
    g_dg: { pack: 'g_dg', g: -9, pan: -0.72, pan2: 0.72, room: 0.14, hall: 0.05, hp: 85, eq: [['peaking', 160, 2, 0.8], ['peaking', 2800, -5, 0.7], ['lowpass', 4800, null, 0.7], ['lowpass', 6000, null, 0.6]], hit: true },
    g_nyl: { pack: 'g_nyl', g: -7, pan: -0.2, pan2: 0.25, room: 0.18, hall: 0.14, hp: 80, eq: [], hit: true },
    g_uke: { pack: 'g_uke', g: -7, pan: -0.26, pan2: 0.3, room: 0.16, hall: 0.08, hp: 180, eq: [], hit: true },
    g_hang: { pack: 'g_hang', g: -7, pan: 0.12, room: 0.2, hall: 0.35, echo: 0.06, hp: 90, eq: [], hit: true },
    g_steel: { pack: 'g_steel', g: -8, pan: 0.12, room: 0.2, hall: 0.2, echo: 0.06, hp: 150, eq: [['peaking', 1800, -2, 0.8]], hit: true },
    g_oca: { pack: 'g_oca', g: -8, pan: 0.05, room: 0.2, hall: 0.24, echo: 0.1, hp: 250, eq: [], rel: 0.18, solo: true },
    g_acc: { pack: 'g_acc', g: -9, pan: -0.12, room: 0.22, hall: 0.14, hp: 140, eq: [['peaking', 2400, -2, 0.8], ['highshelf', 4000, -3]], rel: 0.12, solo: true },
    g_rho: { pack: 'g_rho', g: -6, pan: -0.08, room: 0.08, hall: 0.1, echo: 0.04, hp: 70, eq: [], hit: true },
    g_glock: { pack: 'g_glock', g: -14, pan: 0.18, room: 0.15, hall: 0.25, echo: 0.08, hp: 400, eq: [['highshelf', 5000, -5]], hit: true },
    g_kal: { pack: 'g_kal', g: -8, pan: 0.16, room: 0.15, hall: 0.22, echo: 0.1, hp: 150, eq: [], hit: true },
    rbass: { g: -9, pan: 0, room: 0, hall: 0, hp: 28, eq: [], rel: 0.07 },
    fmb: { g: -11, pan: 0, room: 0, hall: 0, hp: 30, eq: [], rel: 0.06 },
    b808: { g: -8, pan: 0, room: 0, hall: 0, hp: 24, eq: [['lowshelf', 50, -3], ['peaking', 120, 4, 0.8]], rel: 0.09 },
    logd: { g: -9, pan: 0, room: 0.05, hall: 0.03, hp: 28, eq: [], rel: 0.08 },
    reese: { g: -11, pan: 0, room: 0, hall: 0, hp: 30, eq: [['peaking', 300, -2, 1]], rel: 0.1 },
    dbass: { g: -11, pan: 0, room: 0.02, hall: 0, hp: 30, eq: [['peaking', 280, -2, 1]], rel: 0.05 },
    acid: { g: -12, pan: 0, room: 0.05, hall: 0.04, echo: 0.06, hp: 34, eq: [['peaking', 320, -1.5, 1]], rel: 0.05 },
    dlead: { g: -13, pan: 0.03, room: 0.08, hall: 0.26, echo: 0.18, hp: 180, eq: [['peaking', 2600, -1.5, 0.9], ['highshelf', 5000, -3]], rel: 0.12 },
    rave: { g: -13, pan: 0, room: 0.1, hall: 0.2, echo: 0.1, hp: 150, eq: [['highshelf', 5000, -2]], rel: 0.1 },
    ssaw: { g: -13, pan: 0, room: 0.05, hall: 0.2, echo: 0.05, hp: 150, eq: [['highshelf', 5000, -2]], rel: 0.2 },
    org: { g: -13, pan: 0.18, room: 0.16, hall: 0.12, hp: 120, eq: [], rel: 0.06 },
    splk: { g: -12, pan: 0, room: 0.05, hall: 0.18, echo: 0.1, hp: 150, eq: [], rel: 0.14 },
    pluck: { g: -11, pan: 0.05, room: 0.05, hall: 0.2, echo: 0.2, hp: 180, eq: [], rel: 0.16 },
    fme: { g: -11, pan: 0, room: 0.05, hall: 0.2, echo: 0.04, hp: 90, eq: [], rel: 0.3 },
    chip: { g: -17, pan: 0, room: 0.04, hall: 0.04, echo: 0.12, hp: 150, eq: [['highshelf', 7000, -3]], rel: 0.04 },
    vox: { g: -9, pan: 0.04, room: 0.08, hall: 0.3, echo: 0.2, hp: 200, eq: [], rel: 0.16 },
    cow: { g: -12, pan: 0, room: 0.08, hall: 0.12, echo: 0.1, hp: 250, eq: [['highshelf', 4000, -3]], rel: 0.05 },
    vinyl: { g: -26, pan: 0, room: 0, hall: 0, hp: 300, eq: [] },
    rise: { g: -20, pan: 0, room: 0, hall: 0.2, hp: 200, eq: [] },
    // drum kit microphones
    dkick: { g: -5, pan: 0, room: 0, hall: 0, hp: 30, eq: [['peaking', 300, -2, 1]] },
    dsnare: { g: -7, pan: 0, room: 0.2, hall: 0.07, hp: 110, eq: [['highshelf', 6000, -2]] },
    dhat: { g: -13, pan: 0.24, room: 0.06, hall: 0.02, hp: 350, eq: [['highshelf', 7000, -1]] },
    dperc: { g: -10, pan: -0.24, room: 0.18, hall: 0.05, hp: 90, eq: [['highshelf', 6000, -5]] },
    dcym: { g: -15.5, pan: -0.15, room: 0.05, hall: 0.12, hp: 250, eq: [['highshelf', 5000, -4.5]] },
    perc: { g: -5, pan: 0, room: 0.3, hall: 0.34, hp: 28, eq: [['peaking', 320, -2.5, 0.8]] },
    percHi: { g: -15, pan: 0.18, room: 0.15, hall: 0.3, hp: 250, eq: [['highshelf', 5000, -4.5]] },
  };
  const PERC = { gran: ['c_perc', 1], granroll: ['c_perc', 0.6], tom: ['c_perc', 0.55], giant: ['c_perc', 0.6], gong: ['c_perc', 0.5], timp: ['c_timp', 0.7], timproll: ['c_timp', 0.5], swell2: ['c_perc', 1], swell4: ['c_perc', 1], swell8: ['c_perc', 1], cym: ['c_perc', 0.9] };
  for (const [id, lv] of Object.entries({ snr: 0.7, anvil: 0.34, brake: 0.34, darlo: 1, darhi: 0.7, darsl: 0.62, frame: 1, framem: 0.8, conga: 0.8, quinto: 0.7, shake: 0.4, wood: 0.42, wood2: 0.42, claves: 0.32, sleigh: 0.34, tamb: 0.42, whip: 0.45, clap: 0.6, ride: 0.42, bowcym: 0.4 })) PERC[id] = ['c_perc2', lv];
  // band kits: sound -> [recordings, level, name inside the pack, microphone]
  for (const [k, id, ch, lv] of [['kick', 'kick', 'dkick', 1], ['snare', 'snare', 'dsnare', 1], ['xstick', 'xstick', 'dsnare', 0.7], ['hat', 'hatc', 'dhat', 1], ['open', 'hato', 'dhat', 0.8], ['ride', 'rideb', 'dhat', 0.8]]) { PERC['g' + k] = ['g_kit', lv, id, ch]; PERC['l' + k] = ['g_kitlo', lv, id, ch]; }
  Object.assign(PERC, { gcrash: ['g_kit', 1, 'crash', 'dcym'], gtomh: ['g_kit', 0.9, 'tomh', 'dsnare'], gtoml: ['g_kit', 0.9, 'toml', 'dsnare'], shk: ['g_perc', 0.6, 'shkd', 'dperc'] });
  for (const [id, lv] of Object.entries({ cowbell: 0.5, agoh: 0.5, congh: 0.9, congl: 0.9, bongh: 0.8, tambs: 0.45, tri: 0.3, guiro: 0.5, cajb: 1.2, cajs: 1 })) PERC[id] = ['g_perc', lv, id, 'dperc'];
  const BANDCH = { frame: 'dperc', wood: 'dperc', claves: 'dperc', clap: 'dsnare', swell2: 'dcym', swell4: 'dcym' };
  // synthesized drums: level, microphone
  const SPERC = { kbm: 1.1, kpn: 1.1, kun: 0.62, snb: 0.78, snc: 0.78, cpb: 0.66, rmb: 0.62, h7: 0.55, o7: 0.45, skr: 0.42, tkd: 0.7, skick: 1, ssnr: 0.5, shat: 0.16, tick: 0.2, k8: 1, k8s: 0.95, k9: 1, khd: 0.95, khs: 0.9, sdn: 0.8, s8: 0.7, s9: 0.75, str: 0.7, clp: 0.62, snp: 0.7, h8: 0.55, h9: 0.55, o9: 0.45, rm: 0.4, tm9: 0.8 };
  const WIDE = { dsnare: ['s8', 's9', 'str', 'clp', 'snp', 'sdn', 'snb', 'snc', 'cpb'], dperc: ['skr'], sperc: ['ssnr', 'shat'] }; // stereo sounds that share a channel with mono ones
  const SCH = { kbm: 'dkick', kpn: 'dkick', kun: 'dkick', snb: 'dsnare', snc: 'dsnare', cpb: 'dsnare', rmb: 'dsnare', h7: 'dhat', o7: 'dhat', skr: 'dperc', tkd: 'dperc', k8: 'dkick', k8s: 'dkick', k9: 'dkick', khd: 'dkick', khs: 'dkick', sdn: 'dsnare', s8: 'dsnare', s9: 'dsnare', str: 'dsnare', clp: 'dsnare', snp: 'dsnare', rm: 'dsnare', tm9: 'dsnare', h8: 'dhat', h9: 'dhat', o9: 'dhat' };
  const SYN = MG.cineSynth;
  const OWN = new Set(['gcrash', 'cym', 'gride', 'lride', 'shk', 'shake', 'tambs', 'tamb']);
  const HI = new Set(['swell2', 'swell4', 'swell8', 'cym']);

  // ------------------------------------------------------------------ choosing and loading recordings
  const packs = {};   // name -> { zones, byNote... } (meta data only)
  const decoded = new Map(); // zone -> AudioBuffer
  const zkey = (z) => z;

  async function meta(name) {
    if (packs[name]) return packs[name];
    const raw = await MG.rawPack(name);
    const p = { name, zones: raw.zones, ids: {}, layers: [] };
    for (const z of raw.zones) {
      if (z.id) (p.ids[z.id] = p.ids[z.id] || []).push(z);
      else (p.layers[z.l] = p.layers[z.l] || []).push(z);
    }
    return (packs[name] = p);
  }
  /** Stable per-event random number, so a part sounds the same alone and in the mix. */
  const rnd = (ev, k) => { const x = Math.sin(ev.t * 91.17 + (ev.m || 0) * 78.233 + k * 37.719) * 43758.5453; return x - Math.floor(x); };
  function nearest(list, m, take) {
    let bd = 1e9;
    for (const z of list) bd = Math.min(bd, Math.abs(z.n - m) + (z.n > m ? 0.05 : 0));
    const c = list.filter((z) => Math.abs(Math.abs(z.n - m) + (z.n > m ? 0.05 : 0) - bd) < 0.3);
    return c[take % c.length];
  }
  const topDyn = (ev) => ev.v * (ev.x ? Math.max(...ev.x.map((p) => p[1])) : 1);
  /** The recordings one note needs: [zone, 'only' | 'soft' | 'loud'] */
  function zonesFor(ev) {
    const pr = PERC[ev.inst];
    if (pr) {
      const p = packs[pr[0]];
      let list = p && p.ids[pr[2] || ev.inst];
      if (!list) return [];
      const ls = Math.max(...list.map((z) => z.l));
      const l = Math.min(ls, Math.floor(ev.v * (ls + 1) * 0.999));
      list = list.filter((z) => z.l === l);
      return [[ev.m && list[0].n ? nearest(list, ev.m, Math.floor(rnd(ev, 1) * 4)) : list[Math.floor(rnd(ev, 1) * list.length)], 'only']];
    }
    const s = INST[ev.inst === 'revpiano' ? 'c_piano' : ev.inst];
    const p = s && s.pack && packs[s.pack];
    if (!p) return [];
    const n = p.layers.length, dy = topDyn(ev);
    if (ev.inst === 'revpiano') return [[nearest(p.layers[1], ev.m, 0), 'only']];
    if (s.piano) return [[nearest(p.layers[dy < 0.36 ? 0 : dy < 0.7 ? 1 : 2], ev.m, 0), 'only']];
    if (n < 2) return [[nearest(p.layers[0], ev.m, Math.floor(rnd(ev, 2) * 2)), 'only']];
    if (s.hit || s.solo) return [[nearest(p.layers[n > 2 ? Math.min(n - 1, Math.floor(dy * n * 0.999)) : dy > 0.62 ? 1 : 0], ev.m, Math.floor(rnd(ev, 2) * 2)), 'only']];
    const out = [[nearest(p.layers[0], ev.m, 0), 'soft']];
    if (dy > 0.36) out.push([nearest(p.layers[1], ev.m, 0), 'loud']);
    return out;
  }

  const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const BUDGET = (TOUCH ? 110 : 260) * 1e6, REST = (TOUCH ? 40 : 90) * 1e6; // bytes of decoded audio kept between tracks, and once nothing is being recorded

  /** Let the page breathe. (A message, not a timer: browsers slow timers down in background tabs.) */
  const yieldNow = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });

  const decoding = new Map(), inUse = new Set(), busy = new Map(); // songs being recorded right now, and how many pieces of them: their sounds must stay loaded
  const sizeOf = (b) => b.buf.length * b.buf.numberOfChannels * 4, held = () => { let n = 0; for (const b of decoded.values()) n += sizeOf(b); return n; };
  /** Lets go of the notes that were used longest ago, until no more than this many bytes are left. */
  function trim(limit) {
    let n = held(); if (n <= limit) return;
    const mine = [...inUse, ...busy.keys()];
    for (const [z, b] of [...decoded]) { if (n <= limit) break; if (mine.some((x) => x.zones && x.zones.has(z))) continue; decoded.delete(z); n -= sizeOf(b); }
  }
  const sweep = () => { if (MG.host && MG.host.sweep) MG.host.sweep(); }; // browsers clear up when they see fit; the extension may ask for it
  let calm = 0;
  const root = (song) => song.whole || song; // the same song with other instruments on shares the sounds that were made for it
  /** The recording of a song is over, or paused: what was made only for it goes after a moment, unless it is needed again. */
  function release(song) {
    inUse.delete(song);
    const own = root(song), over = () => { if (inUse.has(song)) return; if (busy.has(song)) { setTimeout(over, 2000); return; } song.made = song.zones = null; if (![...inUse, ...busy.keys()].some((x) => root(x) === own)) own.made = null; };
    setTimeout(over, 8000);
    clearTimeout(calm); calm = setTimeout(() => { if (!inUse.size && !busy.size) { trim(REST); sweep(); } }, 6000);
  }
  const decode = (z) => {
    if (!decoding.has(z)) decoding.set(z, MG.decodeB64(z.d).then((buf) => { decoded.set(zkey(z), { buf, off: MG.onsetOf(buf) }); }).finally(() => decoding.delete(z)));
    return decoding.get(z);
  };
  /** Load what a song needs (or only what sounds between two moments). Only the individual notes it uses are decoded. */
  let stage = null; // the small room around the players is the same for every song
  async function prepare(song, from = 0, to = song.duration) {
    const events = song.events.filter((e) => startOf(e) < to + 0.1 && endOf(e) > from - 4.6);
    const need = new Set();
    for (const ev of events) {
      if (PERC[ev.inst]) need.add(PERC[ev.inst][0]);
      else if (ev.inst === 'revpiano') need.add('c_piano');
      else if (INST[ev.inst] && INST[ev.inst].pack) need.add(INST[ev.inst].pack);
    }
    if (events.some((e) => e.inst === 'tex')) need.add(song.sig.src);
    await Promise.all([...need].map(meta));

    const zones = (song.zones = song.zones || new Set()), fresh = new Set();
    const want = (z) => { zones.add(z); const b = decoded.get(z); if (b) { decoded.delete(z); decoded.set(z, b); } else fresh.add(z); };
    for (const ev of events) for (const [z] of zonesFor(ev)) want(z);
    const texSrc = new Map();
    for (const m of new Set(events.filter((e) => e.inst === 'tex').map((e) => e.m))) {
      const p = packs[song.sig.src], z = nearest(p.layers[Math.min(1, p.layers.length - 1)], m, 0);
      texSrc.set(m, z); want(z);
    }
    inUse.add(song);
    trim(BUDGET);
    await Promise.all([...fresh].map(decode));

    // sounds that exist only in this track
    song.made = song.made || (root(song).made = root(song).made || { tex: new Map(), sigp: new Map(), rev: new Map(), syn: new Map() });
    let k = 0;
    const breathe = async () => { if (++k % 3 === 0) await yieldNow(); };
    for (const [m, z] of texSrc) if (!song.made.tex.has(m)) { song.made.tex.set(m, granular(song, m, z)); await breathe(); }
    for (const e of events) {
      if (e.inst === 'sigp' && !song.made.sigp.has(e.m)) { song.made.sigp.set(e.m, bellVoice(song, e.m)); await breathe(); }
      if (SYN.has(e.inst)) { const key = SYN.keyOf(e); if (!song.made.syn.has(key)) { song.made.syn.set(key, SYN.make(song, e)); await breathe(); } }
      if (e.inst === 'revpiano' && !song.made.rev.has(e.m)) song.made.rev.set(e.m, reversed(e));
    }
    if (!song.made.hall) { const hall = makeHall(song.hall, song.seed + '/hall'); song.made.room = stage = stage || makeHall(0.75, 'stage', true); song.made.hall = hall; }
  }
  /** When a note can first be heard (rolls and swells build up before their moment) and when it is surely gone. */
  const startOf = (ev) => ev.t - (ev.land ? (ev.inst === 'swell8' ? 9 : 6.5) : ev.inst === 'revpiano' ? 3.3 : 0.1);
  const endOf = (ev) => ev.t + (ev.d || 0) + 12;
  const newBuffer = (ch, len) => new AudioBuffer({ numberOfChannels: ch, length: len, sampleRate: SR });

  // ------------------------------------------------------------------ per-track sound design
  /** A seamless stereo pad made of hundreds of small grains of one recording. */
  function granular(song, m, z) {
    const g = song.sig, { buf, off } = decoded.get(z), r = new RNG(g.seed, 'grain' + m);
    const src = buf.getChannelData(0), len = Math.floor(SR * 7.5), out = newBuffer(2, len), L = out.getChannelData(0), Rr = out.getChannelData(1);
    const rate0 = Math.pow(2, (m - z.n) / 12) * (buf.sampleRate / SR);
    const a = Math.floor((off + 0.25) * buf.sampleRate), b = Math.min(src.length - 1, Math.floor((off + (z.le || 3.8)) * buf.sampleRate));
    const gl = Math.floor(g.grain * SR), count = Math.floor((len / gl) * g.overlap);
    const win = new Float32Array(gl);
    for (let i = 0; i < gl; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (gl - 1));
    for (let c = 0; c < count; c++) {
      const at = Math.floor(((c + r.range(-g.spray, g.spray)) / count) * len + len) % len;
      const q = r.float(), oct = q < g.oct[0] ? 2 : q < g.oct[0] + g.oct[1] ? 3 : q < g.oct[0] + g.oct[1] + g.oct[2] ? 0.5 : 1;
      const back = r.chance(g.reverse), rate = rate0 * oct * Math.pow(2, (r.gauss() * g.jitter) / 1200);
      const span = gl * rate, room = b - a - span - 2;
      const s0 = a + (room > 0 ? r.float() * room : 0);
      const pan = r.range(-g.width, g.width) * 0.9, gn = r.range(0.5, 1) * (oct === 1 ? 1 : oct === 0.5 ? 0.6 : 0.4);
      const gL = gn * Math.cos(((pan + 1) * Math.PI) / 4), gR = gn * Math.sin(((pan + 1) * Math.PI) / 4);
      for (let i = 0; i < gl; i++) {
        const p = back ? s0 + span - i * rate : s0 + i * rate, j = p | 0;
        if (j < 0 || j + 1 >= src.length) continue;
        const v = (src[j] + (src[j + 1] - src[j]) * (p - j)) * win[i];
        let o = at + i; if (o >= len) o -= len;
        L[o] += v * gL; Rr[o] += v * gR;
      }
    }
    normRms([L, Rr], 0.1);
    return out;
  }
  /** The track's own bell / pluck: its partials, brightness and decay are drawn once per track. */
  function bellVoice(song, m) {
    const g = song.sig, r = new RNG(g.seed, 'bell' + m), f0 = mtof(m), len = Math.floor(SR * 3.4);
    const out = newBuffer(2, len);
    for (let c = 0; c < 2; c++) {
      const d = out.getChannelData(c);
      g.partials.forEach((p, k) => {
        const f = f0 * p.f * Math.pow(2, (c ? 1 : -1) * (1.5 + k * 0.3) / 1200);
        if (f > 15000) return;
        // damped oscillator computed by recurrence (fast, exact)
        const w = (2 * Math.PI * f) / SR, tau = (g.decay * Math.pow(k + 1, -0.75) * Math.pow(440 / f0, 0.35)), q = Math.exp(-1 / (tau * SR));
        const c1 = 2 * q * Math.cos(w), c2 = -q * q;
        let y1 = Math.sin(-w + k) / q, y2 = Math.sin(-2 * w + k) / (q * q);
        for (let i = 0; i < len; i++) { const y = c1 * y1 + c2 * y2; y2 = y1; y1 = y; d[i] += y * p.a; }
      });
      const at = Math.floor(Math.max(0.007, g.attack) * SR);
      let lp = 0;
      const kn = Math.floor(0.012 * SR);
      for (let i = 0; i < kn; i++) { lp += 0.25 * (r.float() * 2 - 1 - lp); d[i] += lp * 0.15 * (1 - i / kn); } // the soft touch of the attack
      for (let i = 0; i < at; i++) d[i] *= i / at;
      for (let i = 0; i < 4000; i++) d[len - 1 - i] *= i / 4000;
    }
    const a = [out.getChannelData(0), out.getChannelData(1)];
    let pk = 0; for (const d of a) for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(d[i]));
    for (const d of a) for (let i = 0; i < len; i++) d[i] *= 0.7 / pk;
    return out;
  }
  function reversed(ev) {
    const [z] = zonesFor(ev)[0], { buf, off } = decoded.get(z);
    const rate = Math.pow(2, (ev.m - z.n) / 12), n = Math.floor(Math.min(3.2, ev.d) * SR), out = newBuffer(2, n);
    for (let c = 0; c < 2; c++) {
      const s = buf.getChannelData(Math.min(c, buf.numberOfChannels - 1)), d = out.getChannelData(c), o = (off + 0.012) * buf.sampleRate;
      for (let i = 0; i < n; i++) { const p = o + i * rate, j = p | 0; const v = j + 1 < s.length ? s[j] + (s[j + 1] - s[j]) * (p - j) : 0; d[n - 1 - i] = v * Math.min(1, i / 700) * Math.pow(1 - i / n, 0.7); }
    }
    return out;
  }
  function normRms(chs, target) {
    let s = 0, n = 0;
    for (const d of chs) { for (let i = 0; i < d.length; i++) s += d[i] * d[i]; n += d.length; }
    const g = target / Math.max(1e-9, Math.sqrt(s / n));
    for (const d of chs) for (let i = 0; i < d.length; i++) d[i] *= g;
  }

  /** Concert-hall reverb: early reflections off walls, then a dense tail whose highs die away faster than its lows. */
  function makeHall(rt, seed, small) {
    const r = new RNG(seed, 'ir'), len = Math.floor(SR * Math.min(6, rt * 1.1 + 0.1)), out = newBuffer(2, len);
    const cut = [260, 900, 2600, 6500], rel = small ? [0.9, 1, 1, 0.8, 0.5] : [1.05, 1.08, 1, 0.66, 0.36];
    const k = cut.map((f) => 1 - Math.exp((-2 * Math.PI * f) / SR));
    const q = rel.map((x) => Math.exp(-6.91 / (rt * x * SR)));
    for (let c = 0; c < 2; c++) {
      const d = out.getChannelData(c), s1 = [0, 0, 0, 0], s2 = [0, 0, 0, 0], e = [1, 1, 1, 1, 1];
      const on = Math.floor((small ? 0.006 : 0.045) * SR);
      for (let i = 0; i < len; i++) {
        const x = r.float() * 2 - 1;
        let prev = 0, y = 0;
        for (let b = 0; b < 4; b++) { s1[b] += k[b] * (x - s1[b]); s2[b] += k[b] * (s1[b] - s2[b]); y += (s2[b] - prev) * e[b] * (b === 0 ? 1.1 : 1); prev = s2[b]; e[b] *= q[b]; }
        y += (x - prev) * e[4] * 0.55; e[4] *= q[4];
        d[i] = y * (i < on ? 0.15 + 0.85 * (i / on) : 1);
      }
      const taps = small ? 10 : 16;
      for (let t = 0; t < taps; t++) {
        const at = Math.floor(SR * (small ? r.range(0.003, 0.03) : 0.009 + 0.075 * Math.pow((t + r.float()) / taps, 1.3)));
        const a = (r.chance(0.5) ? 1 : -1) * (small ? 0.7 : 1.5) * Math.pow(1 - t / taps, 0.7) * r.range(0.5, 1);
        for (let i = 0; i < 14; i++) d[at + i] += a * Math.exp(-i / 3.5) * 0.45; // softened by the wall
      }
      const f = Math.floor(len * 0.12);
      for (let i = 0; i < f; i++) d[len - 1 - i] *= i / f;
    }
    return out;
  }

  // ------------------------------------------------------------------ reverb in background workers
  // Sound and rooms are cut into blocks small enough for the processor's fast memory. That is many times quicker than the
  // browser's own convolver or one long transform, gives the same numbers, and the page stays responsive.
  function reverbKernel(B) {
    const N = 2 * B, C = new Float64Array(B), S = new Float64Array(B), zero = new Float64Array(N);
    for (let i = 0; i < B; i++) { C[i] = Math.cos((Math.PI * i) / B); S[i] = -Math.sin((Math.PI * i) / B); }
    // Decimation in frequency (natural in, scrambled out) and its mirror image: no reordering pass needed.
    function fwd(a, b) {
      for (let h = N >> 1, st = 1; h > 1; h >>= 1, st <<= 1) for (let i = 0; i < N; i += h << 1) for (let p = i, k = 0, e = i + h; p < e; p++, k += st) {
        const q = p + h, x = a[p] - a[q], y = b[p] - b[q], c = C[k], s = S[k];
        a[p] += a[q]; b[p] += b[q]; a[q] = x * c - y * s; b[q] = x * s + y * c;
      }
      for (let p = 0; p < N; p += 2) { const x = a[p + 1], y = b[p + 1]; a[p + 1] = a[p] - x; b[p + 1] = b[p] - y; a[p] += x; b[p] += y; }
    }
    function inv(a, b) {
      for (let p = 0; p < N; p += 2) { const x = a[p + 1], y = b[p + 1]; a[p + 1] = a[p] - x; b[p + 1] = b[p] - y; a[p] += x; b[p] += y; }
      for (let h = 2, st = N >> 2; h < N; h <<= 1, st >>= 1) for (let i = 0; i < N; i += h << 1) for (let p = i, k = 0, e = i + h; p < e; p++, k += st) {
        const q = p + h, c = C[k], s = S[k], x = a[q] * c + b[q] * s, y = b[q] * c - a[q] * s;
        a[q] = a[p] - x; b[q] = b[p] - y; a[p] += x; b[p] += y;
      }
    }
    // Left and right travel together as one complex signal. In scrambled order the mirror of place i in [m, 2m) is 3m-1-i:
    // pulled apart, the left side is kept at i and the right side at its mirror.
    function part(a, b) {
      for (let m = 2; m < N; m <<= 1) for (let i = m, j = 2 * m - 1; i < j; i++, j--) {
        const x = a[i], y = b[i], u = a[j], v = b[j];
        a[i] = (x + u) / 2; b[i] = (y - v) / 2; a[j] = (y + v) / 2; b[j] = (u - x) / 2;
      }
    }
    function join(a, b) {
      for (let m = 2; m < N; m <<= 1) for (let i = m, j = 2 * m - 1; i < j; i++, j--) {
        const x = a[i], y = b[i], u = a[j], v = b[j];
        a[i] = x - v; b[i] = y + u; a[j] = x + v; b[j] = u - y;
      }
    }
    /** The spectrum of up to B stereo samples from `at` on; null if they are silent. used: blocks nobody needs any more. */
    function block(L, R, at, g, used) {
      const m = Math.min(B, L.length - at);
      let e = 0;
      for (let i = 0; i < m; i++) e += L[at + i] * L[at + i] + R[at + i] * R[at + i];
      if (!(e > 1e-9)) return null;
      const t = (used && used.pop()) || [new Float64Array(N), new Float64Array(N)], [a, b] = t;
      for (let i = 0; i < m; i++) { a[i] = L[at + i] * g; b[i] = R[at + i] * g; }
      a.fill(0, m); b.fill(0, m);
      fwd(a, b); part(a, b);
      return t;
    }
    const halls = new Map(); // the last few rooms, taken apart
    /** sends: [{x: [L, R], key, h: [hL, hR] (if this room is new), g}], added into out [L, R]. */
    return function (sends, out) {
      const n = out[0].length, count = Math.ceil(n / B), ya = new Float64Array(N), yb = new Float64Array(N);
      const work = sends.map((s) => {
        let h = halls.get(s.key);
        if (!h) { h = []; for (let at = 0; at < s.h[0].length; at += B) h.push(block(s.h[0], s.h[1], at, s.g)); }
        halls.delete(s.key); halls.set(s.key, h);
        while (halls.size > 3) halls.delete(halls.keys().next().value);
        return { h, s, x: [], used: [] };
      });
      for (let k = 0; k < count; k++) {
        let any = false;
        for (const w of work) { // a room only remembers so far back: older blocks are used again
          const old = k - w.h.length; if (old >= 0 && w.x[old]) { w.used.push(w.x[old]); w.x[old] = null; }
          w.x[k] = block(w.s.x[0], w.s.x[1], k * B, 1, w.used);
        }
        for (const { h, x } of work) for (let p = Math.max(0, k - h.length + 1); p <= k; p++) {
          if (!x[p] || !h[k - p]) continue;
          if (!any) { any = true; ya.set(zero); yb.set(zero); }
          const [xa, xb] = x[p], [ha, hb] = h[k - p];
          for (let i = 0; i < 2; i++) { ya[i] += xa[i] * ha[i]; yb[i] += xb[i] * hb[i]; }
          for (let i = 2; i < N; i++) { const a = xa[i], b = xb[i], c = ha[i], d = hb[i]; ya[i] += a * c - b * d; yb[i] += a * d + b * c; }
        }
        if (!any) continue;
        join(ya, yb); inv(ya, yb);
        const at = k * B, m = Math.min(N, n - at), L = out[0], R = out[1], g = 1 / N;
        for (let i = 0; i < m; i++) { L[at + i] += ya[i] * g; R[at + i] += yb[i] * g; }
      }
      return out;
    };
  }
  const BLOCK = 16384; // samples
  const CREW = Math.max(2, Math.min(5, (navigator.hardwareConcurrency || 4) - 1)), crew = [], line = []; // workers, and the jobs waiting for one
  let workerUrl = '', reverbHere = null, off = 0;
  const reverbLocal = (j) => (reverbHere = reverbHere || reverbKernel(BLOCK))(j.sends, j.out);
  function hire() {
    try {
      if (!workerUrl) workerUrl = URL.createObjectURL(new Blob([`const run=(${reverbKernel})(${BLOCK});onmessage=(e)=>{const o=run(e.data.sends,e.data.out);postMessage(o,[o[0].buffer,o[1].buffer]);if(self.gc)setTimeout(gc,0,{type:'minor'});}`], { type: 'text/javascript' }));
      const w = { worker: new Worker(workerUrl), job: null, rooms: [] };
      w.worker.onmessage = (e) => { const j = w.job; w.job = null; j.res(e.data); deal(); };
      w.worker.onerror = () => { const j = w.job; w.worker.terminate(); crew.splice(crew.indexOf(w), 1); if (j) j.res(reverbLocal(j)); deal(); };
      crew.push(w);
      return w;
    } catch (e) { return null; }
  }
  /** Hands waiting jobs to free workers, if possible to one that already knows the room. */
  function deal() {
    clearTimeout(off);
    while (line.length) {
      const j = line[0], room = j.sends[j.sends.length - 1].key;
      if (j.alive && !j.alive()) { line.shift(); j.res(null); continue; }
      const w = crew.find((x) => !x.job && x.rooms.includes(room)) || crew.find((x) => !x.job) || (crew.length < CREW && hire());
      if (!w && crew.length) return;
      line.shift();
      if (!w) { j.res(reverbLocal(j)); continue; }
      w.job = j;
      const sends = j.sends.map((q) => { const known = w.rooms.includes(q.key); w.rooms = w.rooms.filter((k) => k !== q.key).concat(q.key).slice(-3); return { x: q.x, key: q.key, g: q.g, h: known ? null : q.h }; });
      w.worker.postMessage({ sends, out: j.out }); // copied, so if a worker fails the page itself can do the job
    }
    if (!crew.some((w) => w.job)) off = setTimeout(() => crew.splice(0).forEach((w) => w.worker.terminate()), 2500); // each holds on to tens of megabytes, and is back in a blink
  }
  /** Adds the rooms to a dry recording. Resolves to null if nobody needs it any more (alive() turned false) before it began. */
  const reverb = (sends, out, alive) => new Promise((res) => { line.push({ sends, out, alive, res }); deal(); });
  const known = new WeakMap();
  /** What the reverb needs to know about a room: its sound, how strong it is, and a name to remember it by. */
  function roomOf(b, level) {
    if (!known.has(b)) known.set(b, { key: ++roomOf.n, h: [b.getChannelData(0), b.getChannelData(1)], g: level * irGain(b) });
    return known.get(b);
  }
  roomOf.n = 0;
  /** Same loudness scaling the browser's convolver uses, so any room size gives a comparable level. */
  const irGain = (b) => { let s = 0; for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) s += d[i] * d[i]; } return 0.00125 / Math.sqrt(s / (2 * b.length)); };

  // ------------------------------------------------------------------ rendering
  const JOIN = 1323; // overlap between pieces, in samples
  /** Seconds recorded before a piece starts, so that held notes, echoes and the hall are already sounding. */
  const runIn = (song) => clamp(song.hall * 1.05, 2.2, 4.5);
  const WOW = [[0.45, 1], [0.83, 0.5], [5.1, 0.18]], STEP = 128; // how tape speed wavers: [times per second, strength]; browsers update it every 128 samples
  const runs = new WeakMap();
  /** Seconds of recording used up between two moments of a lo-fi song, exactly as the browser plays it. */
  function tapeRun(song, a, b) {
    let W = runs.get(song);
    if (!W) {
      W = new Float64Array(Math.ceil(((song.duration + 1) * SR) / STEP) + 2);
      for (let i = 1; i < W.length; i++) { let d = 0; for (const [f, amt] of WOW) d += amt * Math.sin((2 * Math.PI * f * (i - 1) * STEP) / SR); W[i] = W[i - 1] + Math.pow(2, (9 * song.lofi * d) / 1200); }
      runs.set(song, W);
    }
    const at = (t) => { const x = clamp((t * SR) / STEP, 0, W.length - 2), i = Math.floor(x); return ((W[i] + (W[i + 1] - W[i]) * (x - i)) * STEP) / SR; };
    return at(b) - at(a);
  }
  /** Records one instrument group from sample `from` to `to`, plus the overlap. Everything that moves (vibrato, echoes, pumping)
      runs on the song's clock, so pieces recorded apart are the same as one long take. Returns [left, right]. */
  async function recordPiece(song, part, from, to, alive) {
    busy.set(song, (busy.get(song) || 0) + 1);
    try { return await record(song, part, from, to, alive); } finally { const n = busy.get(song) - 1; if (n) busy.set(song, n); else busy.delete(song); }
  }
  async function record(song, part, from, to, alive) {
    const total = song.duration, all = Math.ceil(total * SR), start = Math.max(0, Math.floor((from - runIn(song) * SR) / 128) * 128), stop = Math.min(all, to + JOIN), T0 = start / SR;
    const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(6, stop - start, SR);
    const events = song.events.filter((e) => (!part || e.part === part) && startOf(e) < stop / SR && endOf(e) > T0);
    /** A slow oscillator that is already where it would be at this point of the song. */
    const swing = (f, since = T0) => {
      const o = ctx.createOscillator(); o.frequency.value = f;
      if (since > 0) { const p = 2 * Math.PI * ((f * since) % 1); o.setPeriodicWave(ctx.createPeriodicWave(new Float32Array([0, Math.sin(p)]), new Float32Array([0, Math.cos(p)]), { disableNormalization: true })); }
      return o;
    };
    /** Draws a volume shape [[time, level]...], then lets it die away from `end`; joins in the middle if it began earlier. */
    const shape = (p, K, end, rel) => {
      const at = (x) => { if (x <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (K[i][0] > x) return K[i - 1][1] + ((K[i][1] - K[i - 1][1]) * (x - K[i - 1][0])) / (K[i][0] - K[i - 1][0]); return K[K.length - 1][1]; };
      if (end != null && end <= T0) { p.setValueAtTime(at(end) * Math.exp((end - T0) / rel), 0); p.setTargetAtTime(0, 0, rel); return; }
      if (K[0][0] >= T0) p.setValueAtTime(K[0][1], K[0][0] - T0); else p.setValueAtTime(at(T0), 0);
      for (let i = 1; i < K.length; i++) if (K[i][0] > T0) p.linearRampToValueAtTime(K[i][1], K[i][0] - T0);
      if (end != null) p.setTargetAtTime(0, end - T0, rel);
    };
    const N = {
      gain: (v) => { const g = ctx.createGain(); g.gain.value = v; return g; },
      filt: (type, f, gain, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (gain != null) b.gain.value = gain; if (q != null) b.Q.value = q; return b; },
      pan: (v) => { if (!ctx.createStereoPanner) return ctx.createGain(); const p = ctx.createStereoPanner(); p.pan.value = clamp(v, -1, 1); return p; },
    };
    // master tone (linear, so the stems still add up to the full mix)
    // six channels come out: the dry sound, what goes to the stage room, and what goes to the hall
    ctx.destination.channelInterpretation = 'discrete';
    const merge = ctx.createChannelMerger(6);
    merge.connect(ctx.destination);
    const heavy = !!song.heavy;
    const sweep = song.sweep && T0 < song.sweep[1][0] ? song.sweep : null; // an opening heard through a filter that opens up
    const toMaster = (node, ch) => {
      if (sweep) {
        const [[t0, f0], [t1, f1]] = sweep, f = N.filt('lowpass', SR / 2, null, 0.6), from = Math.max(t0, T0);
        f.frequency.setValueAtTime(f0 * Math.pow(f1 / f0, (from - t0) / (t1 - t0)), 0); f.frequency.setValueAtTime(f0 * Math.pow(f1 / f0, (from - t0) / (t1 - t0)), from - T0);
        f.frequency.exponentialRampToValueAtTime(f1, t1 - T0); f.frequency.exponentialRampToValueAtTime(SR / 2, t1 - T0 + 0.01);
        node.connect(f); node = f;
      }
      const sp = ctx.createChannelSplitter(2), own = song.tone && song.tone[2], fix = own ? [['lowshelf', 50, own[0]], ['peaking', 3600, own[1], 0.6], ['highshelf', 8000, own[2]]] : [];
      if (!heavy) for (const f of TONE[song.engine === 4 ? 4 : 3].concat([['highshelf'].concat((song.tone || [2000, 2]).slice(0, 2))], fix.filter((f) => f[2]))) { const b = N.filt(...f); node.connect(b); node = b; }
      node.connect(sp); sp.connect(merge, 0, ch); sp.connect(merge, 1, ch + 1);
    };
    const bus = N.gain(0.5);
    bus.channelCount = 2; bus.channelCountMode = 'explicit';
    toMaster(bus, 0);
    const awake = N.gain(0); awake.connect(bus); // browsers stop the clock of a slow oscillator nobody hears; this keeps them running
    const stereoIn = () => { const g = N.gain(1); g.channelCount = 2; g.channelCountMode = 'explicit'; return g; };
    const roomIn = stereoIn(), hallIn = stereoIn(), echoIn = N.gain(1);
    const pre = ctx.createDelay(0.1); pre.delayTime.value = 0.024;
    toMaster(song.clear ? roomIn.connect(N.filt('highpass', 125, null, 0.6)) : roomIn, 2); // since version 8 the room does not hum along with the booms
    hallIn.connect(pre); toMaster(pre.connect(N.filt('highpass', 130, null, 0.6)), 4);
    { // slow ping-pong echo, tuned to the tempo, that feeds the hall
      echoIn.channelCount = 1; echoIn.channelCountMode = 'explicit';
      const dl = ctx.createDelay(3), dr = ctx.createDelay(3), fb = N.gain(0.36), lp = N.filt('lowpass', 2600), mg = ctx.createChannelMerger(2);
      let t = song.beatSec * (song.meter === 6 ? 1 : 0.75); while (t > 0.75) t /= 2;
      dl.delayTime.value = dr.delayTime.value = t;
      echoIn.connect(lp); lp.connect(dl); dl.connect(dr); dr.connect(fb); fb.connect(lp); dl.connect(mg, 0, 0); dr.connect(mg, 0, 1);
      mg.connect(bus); mg.connect(hallIn);
    }
    // ---- band extras: the pump of dance music, tape wobble, and warmth
    const band = song.engine === 4, wet = band ? 0.55 + 0.45 * song.wet : 1;
    let duck = null, dip = null, wow = null, lofi = null;
    if (band && heavy && song.dip > 0) { // the kick goes first, and the bass blooms behind it
      dip = ctx.createConstantSource(); dip.offset.value = 0; dip.start(); let last = -1;
      for (const t of song.kickTimes) { if (t < last + 0.07 || t >= total) continue; last = t; const k = t - T0; if (k < 0 && T0 > 0) continue; dip.offset.setTargetAtTime(-song.dip, Math.max(0, k - 0.006), 0.005); dip.offset.setTargetAtTime(0, k + 0.07, 0.045); }
    }
    if (band && song.pump > 0) {
      duck = ctx.createConstantSource(); duck.offset.value = 0; duck.start();
      const rel = Math.min(0.32, song.beatSec * 0.62); let last = -1;
      for (const t of song.kickTimes) { if (t < last + 0.09 || t >= total) continue; last = t; const k = t - T0; if (k < 0 && T0 > 0) continue; duck.offset.setTargetAtTime(-song.pump * 0.8, Math.max(0, k - 0.004), 0.004); duck.offset.setTargetAtTime(0, k + 0.05, rel / 2.6); }
    }
    if (band && song.lofi > 0) {
      wow = N.gain(9 * song.lofi); for (const [f, a] of WOW) { const o = swing(f), g = N.gain(a); o.connect(g); g.connect(wow); o.start(); }
      wow.connect(awake);
      lofi = N.filt('lowpass', 12500 - 7000 * song.lofi, null, 0.5); lofi.connect(bus);
    }
    const curve = (k) => { const c = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k) * 0.98; } return c; };
    const wobble = (src, part) => { if (wow && part !== 'drums' && src.detune) wow.connect(src.detune); };
    /** How much of a recording has gone by when this piece begins, for a note that started at t. */
    const gone = (t, wavers) => (wow && wavers ? tapeRun(song, t, T0) : T0 - t);
    /** The extra a note uses up while it slides into place. */
    const slid = (t, gl) => { const r = Math.pow(2, gl / 12); let x = 0; for (let q = (Math.ceil((t * SR) / STEP) * STEP) / SR; q < Math.min(T0, t + 0.09); q += STEP / SR) x += ((Math.pow(r, 1 - (q - t) / 0.09) - 1) * STEP) / SR; return x; };
    const drumLv = (ev) => (band && BAND_LV.drums[ev.inst] ? db(BAND_LV.drums[ev.inst]) : 1);
    /** Nearly every song has a cymbal and many a shaker: each gets one of its own size, or they would all share the same one. */
    const size = (id) => { if (!OWN.has(id)) return 1; const x = Math.sin(song.seed * 12.9898 + id.length * 7.13 + id.charCodeAt(1) * 3.7) * 43758.5453; return Math.pow(2, ((x - Math.floor(x)) * 5 - 3.4) / 12); };
    const chans = new Map();
    /** vol: an instrument that was made louder or softer by hand has a channel of its own, so that nothing else changes. */
    function chan(part, name, second, vol) {
      const key = part + name + (second ? 2 : '') + (vol != null ? '@' + vol : '');
      if (chans.has(key)) return chans.get(key);
      const s = heavy && HEAVY[name] ? Object.assign({}, INST[name], HEAVY[name]) : INST[name];
      const trim = band ? (BAND_TRIM[part] || 0) + (song.clear && part === 'chords' ? -0.8 : 0) + ((part !== 'drums' && BAND_LV[part][name]) || 0) + ((song.mix && song.mix[part]) || 0) + ((heavy && part === 'drums' && song.tone && song.tone[2] && song.tone[2][5]) || 0) : (name === 'guitar' ? 2 : name === 'choir' && part === 'melody' ? 4 : 0) + (part === 'chords' ? -3 : part === 'melody' ? 1.7 : part === 'extras' ? 2.5 + (EXTRA_UP[song.style.concept] || 0) : 0) + ((song.mix && song.mix[part]) || 0);
      const input = N.gain(db(s.g + trim));
      if (WIDE[name] && song.events.some((e) => WIDE[name].includes(e.inst))) { input.channelCount = 2; input.channelCountMode = 'explicit'; } // or else a mono sound gets softer whenever no stereo one is near
      let node = input;
      const chain = (x) => { node.connect(x); node = x; };
      chain(N.filt('highpass', song.clear ? Math.max(s.hp, OPEN[part] || 0) : s.hp, null, 0.6));
      if (song.clear && band && part === 'bass' && song.thin) chain(N.filt('lowshelf', 105, -song.thin));
      for (const [type, f, gain, q] of s.eq) chain(N.filt(type, f, gain, q));
      if (part === 'chords') chain(N.filt('peaking', 2400, -2.5, 0.7)); // space for the tune
      if (s.tune && part !== 'chords') { for (const f of s.tune) chain(N.filt(f[0], f[1], f[2], f[3])); chain(N.gain(db(s.up))); }
      if (s.amp && part === 'melody' && song.tone && song.tone[1] > 2.2) { chain(N.filt('lowpass', s.amp, null, 0.5)); chain(N.gain(1.1)); }
      const drive = song.clear && part === 'drums' ? 1 : song.drive; // the same drums everywhere
      if (band && drive && (part === 'drums' || part === 'bass')) { const k = 0.6 + 0.55 * drive, w = ctx.createWaveShaper(); w.curve = curve(k); w.oversample = heavy ? 'none' : '2x'; chain(N.gain(2)); chain(w); chain(N.gain(0.5 / (1 + 0.16 * drive))); }
      if (s.piano && song.pal.felt) { chain(N.filt('lowpass', part === 'melody' ? 2600 : 1700, null, 0.4)); chain(N.gain(1.35)); }
      if (name === 'tex') {
        // the texture slowly opens and closes
        const open = heavy ? Math.min(song.sig.tone, AIR[song.sig.src] || 4500) : song.sig.tone, f = N.filt('lowpass', open, null, 0.5), lfo = swing(song.sig.motion), d = N.gain(open * song.sig.depth);
        lfo.connect(d); d.connect(f.frequency); lfo.connect(awake); lfo.start(); chain(f);
      }
      chain(N.pan((second && s.pan2 != null ? s.pan2 : s.pan) * (band && part === 'melody' ? 0.4 : 1)));
      if (duck && part !== 'drums' && name !== 'vinyl') { const g = N.gain(1); duck.connect(g.gain); chain(g); }
      if (dip && part === 'bass') { const g = N.gain(1); dip.connect(g.gain); chain(g); }
      if (vol != null) chain(N.gain(vol));
      node.connect(lofi || bus);
      for (const [amt, to] of [[s.room, roomIn], [s.hall, hallIn], [s.echo, echoIn]]) if (amt) { const g = N.gain(amt * (s.g != null && name[0] === 'd' && band ? (song.clear && part === 'drums' ? 1 : Math.min(1, wet)) : wet)); node.connect(g); g.connect(to); }
      chans.set(key, input);
      return input;
    }

    /** One held recording with its volume shape; loops seamlessly for as long as the note lasts. */
    /** Browsers start a recording on a whole sample; saying so ourselves lets a later piece pick it up at exactly the same place. */
    const whole = (s) => Math.round(s * SR) / SR;
    /** Start a recording in its middle, on a whole sample. */
    const enter = (src, at, off, rate) => { const o = Math.ceil(off * SR - 1e-6) / SR; src.start(Math.max(0, at + (o - off) / rate), o); };
    function sustain(ev, z, role, s, out) {
      const { buf, off } = z.syn || decoded.get(z);
      const rate = Math.pow(2, (ev.m - z.n + (rnd(ev, 5) - 0.5) * (s.solo ? 0.05 : 0.08)) / 12);
      const early = ev.leg ? 0 : s.lead || 0;
      let t = ev.t - early, skip = z.syn ? 5 * rnd(ev, 6) : ev.leg ? 0.1 + 0.12 * rnd(ev, 6) : 0;
      if (t < 0) { skip += -t * rate; t = 0; }
      skip = whole(off + skip) - off;
      const end = Math.min(total + 0.5, ev.t + ev.d + (ev.over || 0.02)), rel = s.rel || 0.3;
      if (end + rel * 2.2 <= T0) return;
      const atk = Math.min(ev.atk != null ? ev.atk : ev.leg ? 0.09 : 0.05, (end - t) * 0.5);
      if (t < T0) { // already sounding when this piece begins
        skip += gone(t, ev.part !== 'drums' && ev.inst !== 'vinyl') * rate;
        if (z.le && skip > z.le) skip = z.ls + ((skip - z.ls) % (z.le - z.ls)); else if (off + skip >= buf.duration) return;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf; src.playbackRate.value = rate;
      if (z.le) { src.loop = true; src.loopStart = off + z.ls; src.loopEnd = off + z.le; }
      const g = ctx.createGain();
      const lev = (d) => {
        const amp = Math.pow(d, 1.45) * (ev.lv || 1);
        if (role === 'only') return amp;
        const h = clamp((d - 0.34) / 0.5, 0, 1);
        return amp * (role === 'soft' ? Math.cos((h * Math.PI) / 2) : Math.sin((h * Math.PI) / 2));
      };
      const pts = ev.x || [[0, 1], [1, 0.95]], K = [[t, 0], [t + atk, lev(ev.v * pts[0][1])]];
      for (let i = 1; i < pts.length; i++) { const at = t + pts[i][0] * (end - t); if (at > t + atk + 0.01) K.push([at, lev(ev.v * pts[i][1])]); }
      shape(g.gain, K, end, rel / 3.2);
      if (ev.inst !== 'vinyl') wobble(src, ev.part);
      src.connect(g); g.connect(out);
      if (t < T0) enter(src, 0, off + skip, rate); else src.start(t - T0, off + skip);
      src.stop(end - T0 + rel * 2.2);
    }
    function strike(buf, off, rate, t, d, rel, v, out, ev) {
      if (t < 0) { off += -t * rate; t = 0; }
      off = whole(off);
      const end = d != null && d < (buf.duration - off) / rate ? t + d : null, over = end != null && end + rel * 2.2 <= T0;
      if (over) return;
      if (t < T0) off += (gone(t, ev && ev.part !== 'drums') + (ev && ev.gl ? slid(t, ev.gl) : 0)) * rate;
      if (off >= buf.duration) return;
      const src = ctx.createBufferSource(), g = ctx.createGain(), at = Math.max(0, t - T0);
      src.buffer = buf; src.playbackRate.value = rate;
      if (ev) wobble(src, ev.part);
      if (ev && ev.gl && t >= T0) { src.playbackRate.setValueAtTime(rate * Math.pow(2, ev.gl / 12), at); src.playbackRate.exponentialRampToValueAtTime(rate, at + 0.09); }
      if (t < T0) enter(src, 0, off, rate); else src.start(at, off);
      shape(g.gain, [[t, v]], end, rel / 3);
      if (end != null) src.stop(end - T0 + rel * 2.2);
      if (ev && ev.sh) { const q = N.filt('highshelf', clamp(mtof(ev.m) * 3, 900, 3200), ev.sh); src.connect(q); q.connect(g); } else src.connect(g); // a softer stroke is a rounder one
      g.connect(out);
    }

    function schedule(ev) {
      const s = INST[ev.inst], pr = PERC[ev.inst];
      if (pr) {
        const [[z] = []] = zonesFor(ev);
        if (!z) return;
        const { buf, off } = decoded.get(z), rate = ev.m && z.n ? Math.pow(2, (ev.m - z.n) / 12) : (1 + (rnd(ev, 3) - 0.5) * 0.03) * size(ev.inst);
        const t = ev.land ? ev.t - (z.pk || 0) / rate : ev.t;
        const pan = N.pan(ev.inst === 'tom' ? (rnd(ev, 7) - 0.5) * 0.7 : ev.inst === 'timp' || ev.inst === 'timproll' ? 0.18 : 0);
        pan.connect(chan(ev.part, pr[3] || (band && BANDCH[ev.inst]) || (HI.has(ev.inst) ? 'percHi' : pr[0] === 'c_perc2' ? 'perc2' : 'perc'), false, ev.vol));
        strike(buf, off, rate, t, ev.land ? (z.pk || 0) / rate + 0.35 : ev.d > 0 ? ev.d : null, ev.land ? 1.2 : 0.05, Math.pow(ev.v, 1.4) * pr[1] * drumLv(ev), pan);
        return;
      }
      if (SPERC[ev.inst]) { const z = song.made.syn.get(SYN.keyOf(ev)); strike(z.syn.buf, 0, 1, ev.t, ev.d > 0 ? ev.d : null, 0.05, Math.pow(ev.v, 1.4) * SPERC[ev.inst] * drumLv(ev), chan(ev.part, SCH[ev.inst] || 'sperc', false, ev.vol)); return; }
      if (!s) return;
      const out = chan(ev.part, ev.inst, ev.div, ev.vol), lv = ev.lv || 1; // lv: set by whoever balanced the song
      if (SYN.has(ev.inst)) {
        const z = song.made.syn.get(SYN.keyOf(ev));
        if (SYN.isLoop(ev.inst)) sustain(ev, z, 'only', s, out);
        else strike(z.syn.buf, 0, 1, ev.t, ev.d, ev.inst === 'braam' ? 0.7 : ev.ring > 0.3 ? Math.min(ev.ring, 0.6) : s.rel || 0.12, Math.pow(ev.v, 1.35) * lv, out, ev);
        return;
      }
      if (ev.inst === 'c_sub') {
        const end = ev.t + ev.d; if (end + 0.6 <= T0) return;
        const into = Math.max(0, T0 - ev.t), o = swing(mtof(ev.m), into), o2 = swing(mtof(ev.m + 12), into), g = ctx.createGain(), g2 = N.gain(0.18);
        shape(g.gain, [[ev.t, 0], [ev.t + Math.min(0.12, ev.d * 0.4), ev.v]], end, 0.09);
        o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out); [o, o2].forEach((x) => { x.start(Math.max(0, ev.t - T0)); x.stop(end + 0.6 - T0); });
        return;
      }
      if (ev.inst === 'tex') {
        const buf = song.made.tex.get(ev.m); if (!buf) return;
        const end = ev.t + ev.d + (ev.over || 0), a = Math.min(ev.atk || 1, ev.d * 0.6); if (end + 2 <= T0) return;
        const src = ctx.createBufferSource(), g = ctx.createGain();
        src.buffer = buf; src.loop = true;
        const into = whole(rnd(ev, 8) * buf.duration); if (ev.t < T0) enter(src, 0, (into + T0 - ev.t) % buf.duration, 1); else src.start(ev.t - T0, into);
        shape(g.gain, [[ev.t, 0], [ev.t + a, ev.v]], Math.max(ev.t + a, end - 0.6), 0.5);
        src.connect(g); g.connect(out); src.stop(end + 2 - T0);
        return;
      }
      if (ev.inst === 'sigp') { const b = song.made.sigp.get(ev.m); if (b) strike(b, 0, 1, ev.t, ev.ring ? ev.d + 1 : ev.d, ev.ring || 0.6, Math.pow(ev.v, 1.3) * (ev.far ? 0.6 : 0.9) * lv, out); return; }
      if (ev.inst === 'revpiano') { const b = song.made.rev.get(ev.m); if (b) strike(b, 0, 1, ev.t - b.duration, null, 0.1, Math.pow(ev.v, 1.2), out); return; }
      const zs = zonesFor(ev);
      if (s.hit) {
        const [z] = zs[0], { buf, off } = decoded.get(z);
        const soft = s.piano && z.l === 0 ? 0.92 : 1;
        // spiccato and pizzicato ring out by themselves; piano notes are held by the pedal, then damped
        strike(buf, off, Math.pow(2, (ev.m - z.n) / 12), ev.t, s.piano || ev.ring || ev.part === 'bass' ? ev.d : null, ev.ring || s.rel || (ev.part === 'bass' ? 0.1 : 0.3), Math.pow(ev.v, band ? 1.25 : 1.5) * soft * lv, out, ev);
      } else for (const [z, role] of zs) sustain(ev, z, role, s, out);
    }

    // notes are created a few seconds ahead of the render position, which keeps long pieces fast
    const queue = events.map((ev) => ({ ev, s: startOf(ev) })).sort((x, y) => x.s - y.s), len = (stop - start) / SR, WIN = 3;
    let qi = 0, quit = null;
    const until = (t) => { for (; qi < queue.length && queue[qi].s < t + T0; qi++) schedule(queue[qi].ev); };
    const cancelled = new Promise((res) => { quit = res; });
    if (typeof ctx.suspend === 'function') {
      until(WIN + 0.6);
      for (let t = WIN; t < len - 0.05; t += WIN) {
        const at = (Math.floor((t * SR) / 128) * 128) / SR;
        // a recording nobody waits for any more simply never resumes
        ctx.suspend(at).then(() => { if (alive && !alive()) { quit(null); return; } until(at + WIN + 0.6); ctx.resume(); }, () => {});
      }
    } else until(Infinity);
    const x = await Promise.race([ctx.startRendering(), cancelled]);
    if (!x) return null;
    const ch = (c) => x.getChannelData(c), { room, hall } = song.made;
    const mixed = await reverb([Object.assign({ x: [ch(2), ch(3)] }, roomOf(room, 0.4)), Object.assign({ x: [ch(4), ch(5)] }, roomOf(hall, 0.425))], [ch(0), ch(1)], alive);
    if (mixed && heavy) await finishTone(mixed[0], mixed[1], song);
    return mixed && mixed.map((d) => d.subarray(from - start));
  }
  /** The tone of a song with weight, all in one go on the finished sound: its own correction, and what the two ears hear differently: nothing
      in the deep end, and less at the top, where width makes a sound thin. Works in place, a few seconds at a time so the page stays quick. */
  async function finishTone(L, R, song) {
    const own = (song.tone && song.tone[2]) || [0, 0, 0, 0, 0], both = TONE7[song.engine === 4 ? 4 : 3].concat([['highshelf'].concat((song.tone || [2000, 2]).slice(0, 2))], [['lowshelf', 55, own[0]], ['peaking', 95, own[1], 0.8], ['peaking', 450, own[2], 0.55], ['peaking', 3600, own[3], 0.6], ['highshelf', 8000, own[4]]]).filter((f) => f[0] === 'highpass' || f[2]);
    const chain = both.map((f) => [biquad(...f), new Float64Array(4), new Float64Array(4)]), apart = [['highpass', 130, null, 0.6], ['highshelf', 2600, song.engine === 4 ? -6 : -1.5]].map((f) => [biquad(...f), new Float64Array(4)]);
    for (let a = 0, n = L.length, step = 4 * SR; a < n; a += step) {
      const b = Math.min(n, a + step), l = L.subarray(a, b), r = R.subarray(a, b);
      for (const [c, x, y] of chain) { run(l, c, x); run(r, c, y); }
      const side = new Float32Array(b - a);
      for (let i = 0; i < side.length; i++) { side[i] = (l[i] - r[i]) * 0.5; l[i] = (l[i] + r[i]) * 0.5; }
      for (const [c, x] of apart) run(side, c, x);
      for (let i = 0; i < side.length; i++) { r[i] = l[i] - side[i]; l[i] += side[i]; }
      if (b < n) await yieldNow();
    }
  }
  /** The filters of the browser as numbers [b0, b1, b2, a1, a2], for work on finished sound. */
  function biquad(type, f, gain, q) {
    const w = (2 * Math.PI * f) / SR, c = Math.cos(w), s = Math.sin(w), A = Math.pow(10, (gain || 0) / 40);
    let b, a;
    if (type === 'highpass') { const k = s / (2 * Math.pow(10, q / 20)); b = [(1 + c) / 2, -1 - c, (1 + c) / 2]; a = [1 + k, -2 * c, 1 - k]; }
    else if (type === 'peaking') { const k = s / (2 * q); b = [1 + k * A, -2 * c, 1 - k * A]; a = [1 + k / A, -2 * c, 1 - k / A]; }
    else { const k = Math.sqrt(2 * A) * s, d = type === 'lowshelf' ? 1 : -1; b = [A * (A + 1 - d * (A - 1) * c + k), 2 * d * A * (A - 1 - d * (A + 1) * c), A * (A + 1 - d * (A - 1) * c - k)]; a = [A + 1 + d * (A - 1) * c + k, -2 * d * (A - 1 + d * (A + 1) * c), A + 1 + d * (A - 1) * c - k]; }
    return b.concat(a.slice(1)).map((x) => x / a[0]);
  }
  function run(x, [b0, b1, b2, a1, a2], m) {
    let [x1, x2, y1, y2] = m;
    for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
    m[0] = x1; m[1] = x2; m[2] = Math.abs(y1) < 1e-20 ? 0 : y1; m[3] = Math.abs(y2) < 1e-20 ? 0 : y2;
  }

  // ------------------------------------------------------------------ mastering
  /** Loudness tools. Whole songs are mastered in a background worker, so the page never stutters. */
  function masterKernel() {
    const db = (x) => Math.pow(10, x / 20), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), CEIL = db(-1.3), HOP = 32;
    /** The power of every tenth of a second as the ear weighs it (ITU-R BS.1770), after the gain curve g. */
    function weigh(L, R, sr, g) {
      const n = L.length, blk = Math.floor(sr * 0.1), pw = new Float64Array(Math.floor(n / blk));
      for (const x of [L, R]) {
        // the two standard filters, recomputed for this sample rate
        const K = Math.tan((Math.PI * 1681.974) / sr), Vh = Math.pow(10, 3.99984 / 20), Vb = Math.pow(Vh, 0.499667), Q = 0.707175, a0 = 1 + K / Q + K * K;
        const b = [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0], a = [(2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
        const K2 = Math.tan((Math.PI * 38.1355) / sr), Q2 = 0.500327, c0 = 1 + K2 / Q2 + K2 * K2, d = [(2 * (K2 * K2 - 1)) / c0, (1 - K2 / Q2 + K2 * K2) / c0];
        let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0, s = 0;
        for (let i = 0; i < pw.length * blk; i++) {
          const v = g ? x[i] * g[i] : x[i], y = b[0] * v + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2;
          const z = y - 2 * y1 + y2 - d[0] * z1 - d[1] * z2;
          x2 = x1; x1 = v; y2 = y1; y1 = y; z2 = z1; z1 = z;
          s += z * z;
          if ((i + 1) % blk === 0) { pw[(i + 1) / blk - 1] += s / blk; s = 0; }
        }
      }
      return pw;
    }
    /** Integrated loudness (LUFS) of those powers: stretches much quieter than the rest don't count. */
    function loud(pw) {
      const m = [];
      for (let i = 0; i + 4 <= pw.length; i++) m.push((pw[i] + pw[i + 1] + pw[i + 2] + pw[i + 3]) / 4);
      const mean = (a) => a.reduce((p, q) => p + q, 0) / Math.max(1, a.length), lk = (p) => -0.691 + 10 * Math.log10(Math.max(p, 1e-12));
      const g1 = m.filter((p) => lk(p) > -70);
      if (!g1.length) return -70;
      const th = lk(mean(g1)) - 10;
      return lk(mean(g1.filter((p) => lk(p) > th)));
    }
    /** Slow, gentle levelling from a power outline (one value every `hop` seconds): quiet openings stay audible under a video, climaxes don't jump out. */
    function level(e, hop, k0) {
      const m = e.length, sm = (tau, src) => { const c = Math.exp(-hop / tau), o = new Float32Array(m); let y = src[0]; for (let k = 0; k < m; k++) { y = c * y + (1 - c) * src[k]; o[k] = y; } y = o[m - 1]; for (let k = m - 1; k >= 0; k--) { y = c * y + (1 - c) * o[k]; o[k] = y; } return o; };
      const slow = sm(0.9, e), ref = 10 * Math.log10(Array.from(slow).sort((a, b) => a - b)[Math.floor(m * 0.8)] + 1e-12);
      return slow.map((x) => { const d = 10 * Math.log10(x + 1e-12) - ref; return db(k0 * (d > 0 ? -d * 0.4 : Math.min(5, -Math.max(d, -24) * 0.22))); });
    }
    function leveller(L, R, sr, g, k0) {
      const n = L.length, hop = 512, m = Math.ceil(n / hop), e = new Float32Array(m);
      for (let k = 0; k < m; k++) { let s = 0; const a = k * hop, b = Math.min(n, a + hop); for (let i = a; i < b; i++) s += L[i] * L[i] + R[i] * R[i]; e[k] = s / (2 * (b - a)); }
      const gd = level(e, hop / sr, k0);
      for (let i = 0; i < n; i++) { const p = i / hop, k = p | 0, q = Math.min(m - 1, k + 1); g[i] *= gd[k] + (gd[q] - gd[k]) * (p - k); }
    }
    function limit(L, R, sr, g) {
      const n = L.length, look = Math.floor(sr * 0.006), lim = new Float32Array(n);
      for (let i = 0; i < n; i++) { const pk = Math.max(Math.abs(L[i]), Math.abs(R[i])) * g[i]; lim[i] = pk > CEIL ? CEIL / pk : 1; }
      const step = 1 / look;
      for (let i = n - 2; i >= 0; i--) lim[i] = Math.min(lim[i], lim[i + 1] + step);
      const rel = 1 - Math.exp(-1 / (sr * 0.18));
      let cur = 1;
      for (let i = 0; i < n; i++) { cur = Math.min(lim[i], cur + (1 - cur) * rel); g[i] *= cur; }
    }
    /** One value every HOP samples: the lowest nearby, so that no peak slips through. */
    function thin(g) {
      const n = g.length, c = new Float32Array(Math.ceil(n / HOP) + 1);
      for (let k = 0; k < c.length; k++) { let m = Infinity; for (let i = Math.max(0, (k - 1) * HOP); i < Math.min(n, (k + 1) * HOP); i++) if (g[i] < m) m = g[i]; c[k] = m === Infinity ? 0 : m; }
      return c;
    }
    /** Such a curve for every sample. */
    function widen(c, n) { const g = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i / HOP, k = p | 0; g[i] = c[k] + (c[Math.min(c.length - 1, k + 1)] - c[k]) * (p - k); } return g; }
    /** The curve of a song in which an instrument was made louder by hand: it dips where the sound would go over the top, instead of cutting it off. */
    function tame(L, R, sr, o) { const g = widen(o.curve, L.length); limit(L, R, sr, g); return thin(g); }
    /** The volume curve that masters a song: one value every HOP samples. o: {target (LUFS), level, fade (s)} */
    function curve(L, R, sr, o) {
      const n = L.length, g = new Float32Array(n).fill(1);
      leveller(L, R, sr, g, o.level);
      for (let pass = 0; pass < 2; pass++) {
        const gain = db(clamp(o.target - loud(weigh(L, R, sr, g)), -30, 24));
        for (let i = 0; i < n; i++) g[i] *= gain;
        limit(L, R, sr, g);
      }
      const fi = Math.floor(sr * 0.012), fl = Math.floor(sr * o.fade);
      for (let i = 0; i < fi; i++) g[i] *= i / fi;
      for (let i = Math.max(0, n - fl); i < n; i++) { const x = (i - (n - fl)) / fl; g[i] *= Math.pow(Math.cos((x * Math.PI) / 2), 1.5); }
      return thin(g);
    }
    /** Applies a mastering curve to a mix; if the mixer was changed, the loudness is brought back to its target. */
    function finish(L, R, sr, o) {
      const n = L.length, g = widen(o.curve, n);
      if (o.changed) { const x = db(clamp(o.target - loud(weigh(L, R, sr, g)), -20, 14)); for (let i = 0; i < n; i++) g[i] *= x; }
      if (!o.stem || o.louder) limit(L, R, sr, g); // one instrument alone can be a little higher than the whole song, where the others pull the other way
      for (let i = 0; i < n; i++) { L[i] = clamp(L[i] * g[i], -CEIL, CEIL); R[i] = clamp(R[i] * g[i], -CEIL, CEIL); }
    }
    return { db, clamp, CEIL, HOP, weigh, loud, level, curve, tame, finish };
  }
  const K = masterKernel();
  let helper = null, jobs = 0, idle = 0;
  const waiting = new Map();
  /** Runs a mastering job in the worker (the sound is handed over, not copied); falls back to the page itself. */
  function master(op, L, R, o) {
    const here = () => { const c = op === 'finish' ? (K.finish(L, R, SR, o), null) : K[op](L, R, SR, o); return { L, R, c }; };
    if (!helper) {
      try {
        const w = new Worker(URL.createObjectURL(new Blob([`const K=(${masterKernel})();onmessage=(e)=>{const{id,op,L,R,sr,o}=e.data;const c=op==='finish'?(K.finish(L,R,sr,o),null):K[op](L,R,sr,o);postMessage({id,L,R,c},[L.buffer,R.buffer]);}`], { type: 'text/javascript' })));
        w.onmessage = (e) => { waiting.get(e.data.id)(e.data); waiting.delete(e.data.id); clearTimeout(idle); idle = setTimeout(() => { if (!waiting.size && helper && helper.w === w) { w.terminate(); helper = null; } }, 4000); };
        helper = { w };
      } catch (e) { helper = { none: true }; }
    }
    if (helper.none) return Promise.resolve(here());
    return new Promise((res) => { const id = ++jobs; waiting.set(id, res); helper.w.postMessage({ id, op, L, R, sr: SR, o }, [L.buffer, R.buffer]); });
  }
  /** Loudness: -16 LUFS for scores, -14 for band music (what streaming sites and social apps expect). */
  const plan = (song) => ({ target: song.engine === 4 ? -14 : -16, level: song.engine === 4 ? 0.5 : 1, fade: song.fadeOut || Math.min(1.8, song.tail * 0.5) });

  MG.audio = {
    SR, JOIN, kernel: K, kernelCode: masterKernel, plan, prepare, recordPiece, echo: runIn,
    release, held,
    /** Nobody is listening: keeps few notes, or none at all. */
    rest(all) { trim(all ? 0 : REST); sweep(); },
    /** less: dB the song is meant to stay below its usual loudness, because some instruments are off. */
    curve: (L, R, song, less = 0) => { const p = plan(song); return master('curve', L, R, Object.assign(p, { target: p.target + less })).then((x) => x.c); },
    /** The same curve, held back where this louder mix would go over the top. */
    tame: (L, R, curve) => master('tame', L, R, { curve }).then((x) => x.c),
    finish: (L, R, song, curve, more) => master('finish', L, R, Object.assign(plan(song), { curve }, more)),
  };
})();
