/* The instruments of a song by name. The composers write for some 130 sounds; here they are grouped into what a listener would
   call one instrument (a kick, the violins), so that each can be named and turned on or off by itself.
   The short word in front is kept in the library and in links: it must not change, and new groups can go anywhere. */
(function () {
  'use strict';
  const MG = window.MG;
  // lanes list them in this order
  const GROUPS = [
    // drums
    ['kick', 'kick', 'gkick lkick k8 k8s k9 khd khs skick kbm kpn kun'], ['snare', 'snare', 'gsnare lsnare snr ssnr sdn s8 s9 str snb snc'], ['rim', 'rimshot', 'rm gxstick lxstick rmb'], ['clap', 'claps', 'clp clap cpb'], ['snap', 'finger snaps', 'snp'],
    ['hats', 'hats', 'ghat lhat gopen lopen h8 h9 o9 shat h7 o7'], ['ride', 'ride cymbal', 'gride lride ride'], ['crash', 'crash cymbal', 'gcrash cym'], ['bowcym', 'bowed cymbal', 'bowcym'], ['swell', 'cymbal swells', 'swell2 swell4 swell8'],
    ['shaker', 'shaker', 'shk shake'], ['shekere', 'shekere', 'skr'], ['tamb', 'tambourine', 'tambs tamb'], ['sleigh', 'sleigh bells', 'sleigh'], ['tri', 'triangle', 'tri'], ['tick', 'clock ticks', 'tick'],
    ['toms', 'toms', 'gtomh gtoml tm9 tom'], ['giant', 'giant drums', 'giant'], ['bassdrum', 'bass drum', 'gran granroll'], ['timpani', 'timpani', 'timp timproll'], ['gong', 'gong', 'gong'],
    ['congas', 'congas', 'congh congl conga quinto'], ['bongos', 'bongos', 'bongh'], ['talking', 'talking drum', 'tkd'], ['cajon', 'cajón', 'cajb cajs'], ['frame', 'frame drum', 'frame framem'], ['darbuka', 'darbuka', 'darhi darlo darsl'],
    ['wood', 'woodblock', 'wood wood2'], ['claves', 'claves', 'claves'], ['cowbell', 'cowbell', 'cowbell'], ['agogo', 'agogô', 'agoh'], ['guiro', 'guiro', 'guiro'], ['metal', 'metal hits', 'anvil brake'], ['whip', 'whip', 'whip'],
    // bass
    ['ebass', 'electric bass', 'g_ebass'], ['upright', 'double bass', 'g_up upright'], ['basses', 'double basses', 'c_cb'], ['sbass', 'synth bass', 'sbass'], ['rbass', 'round bass', 'rbass'], ['b808', '808 bass', 'b808'], ['reese', 'growling bass', 'reese'],
    ['fmbass', 'FM bass', 'fmb'], ['dbass', 'distorted bass', 'dbass'], ['acid', 'acid synth', 'acid'], ['logdrum', 'log drum', 'logd'], ['sub', 'sub bass', 'c_sub'], ['blast', 'trailer blasts', 'braam'],
    // keys, guitars, plucked and tuned
    ['piano', 'piano', 'c_piano'], ['epiano', 'electric piano', 'g_rho fme'], ['organ', 'organ', 'org'], ['pipes', 'pipe organ', 'c_organ'], ['harpsi', 'harpsichord', 'c_hpsi'], ['accord', 'accordion', 'g_acc'],
    ['aguitar', 'acoustic guitar', 'g_ag guitar'], ['eguitar', 'electric guitar', 'g_eg'], ['dguitar', 'distorted guitar', 'g_dg'], ['jguitar', 'jazz guitar', 'g_jg'], ['nylon', 'nylon guitar', 'g_nyl'], ['ukulele', 'ukulele', 'g_uke'], ['harp', 'harp', 'c_harp harp'], ['zither', 'zither', 'c_zither'],
    ['marimba', 'marimba', 'c_marimba'], ['vibes', 'vibraphone', 'c_vibes'], ['xylo', 'xylophone', 'c_xylo'], ['glock', 'glockenspiel', 'g_glock'], ['kalimba', 'kalimba', 'g_kal'], ['hang', 'hang drum', 'g_hang'], ['steel', 'steel drum', 'g_steel'], ['chimes', 'chimes', 'c_chime'], ['tubular', 'church bells', 'c_bells'],
    // strings, brass, winds
    ['violins', 'violins', 'c_vln'], ['violas', 'violas', 'c_vla'], ['cellos', 'cellos', 'c_vc'], ['tremolo', 'trembling strings', 'c_trem'], ['spicc', 'short strings', 'c_spic'], ['pizz', 'plucked strings', 'c_pizz'], ['solovln', 'solo violin', 'c_solo'],
    ['horns', 'French horns', 'c_horn'], ['lowbrass', 'trombones', 'c_low'], ['stabs', 'short brass', 'c_stac'], ['trumpet', 'trumpet', 'c_tpt'], ['sax', 'saxophone', 'c_sax'], ['flute', 'flute', 'c_flute'], ['oboe', 'oboe', 'c_oboe'], ['clarinet', 'clarinet', 'c_clar'], ['bassoon', 'bassoon', 'c_bsn'],
    ['ocarina', 'ocarina', 'g_oca'], ['harmon', 'harmonica', 'c_harm'], ['choir', 'choir', 'choir'],
    // synths and textures
    ['pad', 'synth pad', 'pad'], ['pulse', 'synth pulse', 'seq'], ['splucks', 'synth plucks', 'splk'], ['saws', 'synth chords', 'ssaw'], ['rave', 'rave stabs', 'rave'], ['lead', 'synth lead', 'slead'], ['dlead', 'distorted lead', 'dlead'], ['pluck', 'synth pluck', 'pluck'], ['chip', '8-bit synth', 'chip'],
    ['vocal', 'vocal chops', 'vox'], ['cowlead', 'cowbell lead', 'cow'], ['bells', 'synth bells', 'sigp'], ['texture', 'soft texture', 'tex'], ['drone', 'low drone', 'drone'], ['revpiano', 'reversed piano', 'revpiano'], ['riser', 'risers', 'rise'], ['vinyl', 'vinyl crackle', 'vinyl'],
  ];
  const of = new Map(), rank = new Map();
  GROUPS.forEach(([key, name, ids], i) => { rank.set(key, i); ids.split(' ').forEach((id) => of.set(id, { key, name })); });
  /** The instrument a sound belongs to: {key, name}. A sound nobody named yet counts as one of its own. */
  const find = (id) => { let g = of.get(id); if (!g) of.set(id, (g = { key: id.replace(/[^a-z0-9]/g, ''), name: id })); return g; };
  const seen = new WeakMap();
  /** What plays in a song: for every lane a list of {key, name, events}. */
  function list(song) {
    let out = seen.get(song);
    if (out) return out;
    out = Object.fromEntries(MG.STEMS.map((p) => [p, new Map()]));
    for (const e of song.events) { const g = find(e.inst), l = out[e.part]; if (!l.has(g.key)) l.set(g.key, { key: g.key, name: g.name, events: [] }); l.get(g.key).events.push(e); }
    for (const p of MG.STEMS) out[p] = [...out[p].values()].sort((a, b) => (rank.has(a.key) ? rank.get(a.key) : 999) - (rank.has(b.key) ? rank.get(b.key) : 999));
    seen.set(song, out);
    return out;
  }
  MG.instruments = { find, list, keyOf: (id) => find(id).key, KEY: /^[a-z0-9]{2,12}$/ };
})();
