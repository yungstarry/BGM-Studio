/* The recipes of the drop booms: what lands when a drum build (fx-drums.js) arrives. They all come from one sound that was right: the
   last hit of "Four on the floor". That is one round, deep kick, a few big skin drums struck with it, and the dark air they push, gone
   in under half a second. Nothing in it rings and nothing buzzes, so nothing here may either: no synths, no driven overtones, no metal.
   Like fx-drums.js this file also runs in the workers that make effects (MG.fxCode, see fx-desk.js). */
(function () {
  function recipes(MG) {
  'use strict';
  const { kit } = MG.fx;
  const { as, clamp, pair, by, sum, filter, steep, push, sub, saws, puff, minor, group, add, ALL, DRUMS, claps, giants, skin, kicks, strokes } = kit;

  // ------------------------------------------------------------------ what Four on the floor is made of
  /** Lands at once, stays, then fades. */
  const stay = (hold, fade, rise = 0.003) => (t) => Math.min(1, t / rise) * Math.exp(-Math.max(0, t - hold) / fade);
  /** The bass between the kicks of Four on the floor, and only there: a deep tone, driven until its overtones growl, without its lowest octave.
      open, close: the highest pitch that comes through at first and later on (Hz); turn: seconds in which it closes; wide: cents between the sides. */
  function buzz(o, k, r, at, f, { hold = 0.5, fade = 0.5, g = 0.5, open = 1700, close = 420, turn = 0.6, drive = 4, wide = 7, up = 1, env = stay(hold, fade, 0.004), sec = hold + fade * 6, wet = 0.25, lp = null, stop = 0 } = {}) {
    const hz = typeof f === 'function' ? f : () => f, cut = lp || ((t) => close + (open - close) * Math.exp(-t / turn)), top = k.tune ** 0.5;
    const x = pair((c) => { const s = c ? 1 : -1, d = sum([saws(sec, (t) => hz(t) * up, [-wide * 0.4 * s, wide * 0.6 * s], r), 0.8], [saws(sec, (t) => hz(t) * 2 * up, [wide * s, -wide * 0.7 * s], r, 0.42), 0.5]); push(d, k.hot(drive)); return steep(filter(d, 'lp', (t) => cut(t) * top), 'hp', 88); });
    filter(x, 'lp', (t) => cut(t) * 1.5 * top); const y = by(x, env); o.put(stop ? choke(y, stop) : y, at, g, { wet, as: 'buzz' });
  }
  /** The body: big drums struck together, and the dark air they push. n: how many drums. */
  function body(o, k, r, at, { n = 5, rate = 0.7, g = 0.9, lp = 3200, spread = 0.014, bloom = 0.3, long = 0.3, kick = 0.5, wet = 0.7 } = {}) {
    if (n) o.put(giants(o, k, r, { n, rate, lp, spread })(), at, g, { wet, as: 'drum' });
    if (kick) o.put(o.rec('kick', { rate: r.range(0.78, 0.92) * k.tune, hp: 105, lp: 3000 }), at, kick * k.punch, { wet: wet * 0.4, as: 'kick' });
    if (bloom) o.put(puff(r, 120, r.range(650, 950), long, { rise: 0.006, shared: 0.3, drive: 2.2 }), at + 0.004, bloom, { wet, as: 'air' });
  }
  const ROOM = { dark: 0.75, lo: 190, hi: 3400, g: 0.42 }, BIG = { uses: DRUMS.uses, push: 3 };
  const WORDS = 'drop boom beat drop bass deep after build ending kick floor ';
  group('drop', 'Drop booms', 'steel');
  const boom = (id, name, say, words, sec, fn) => add(id, name, say, WORDS + words, sec, ALL, Object.assign({ top: 0 }, BIG), fn);

  // ================================================================== where they come from
  boom('bhouse', 'Four on the floor', 'The boom, then straight into the kicks', 'house techno edm club kick four floor dance groove', [2.4, 5.4, 12], (o, k, r) => {
    const u = r.range(0.462, 0.5), n = Math.max(4, Math.round((k.sec - 0.6) / u / 4) * 4), f = k.low(44, 52), t3 = minor(k, r), key = r.pick([[0, 0, 0], [0, 0, t3], [0, 7, 0]]); o.lift = 1; body(o, k, r, 0, { n: 6, rate: 0.66, g: 1, wet: 1 }); const beat = Array.from({ length: n + 1 }, (_, i) => [i * u, i ? 0.92 : 1.1, 1]); kicks(o, k, r, f, beat, { hold: 0.09, fade: 0.12, drive: 2.4, skin: 0.7 });
    for (let i = 0; i < n; i++) for (let j = 1; j < 4; j++) { const t = (i + j / 4) * u, q = f * Math.pow(2, key[j - 1] / 12); o.bass(sub({ f: q, from: q * 1.1, hold: u * 0.12, fade: u * 0.05, drive: k.hot(2) }), t, j === 2 ? 0.62 : 0.5); buzz(o, k, r, t, q, { up: 2, hold: u * 0.12, fade: u * 0.05, sec: u * 0.26, open: 1500, close: 900, g: j === 2 ? 0.6 : 0.46, wet: 0.2 }); }
    strokes(o, r, Array.from({ length: n >> 1 }, (_, i) => [(2 * i + 1) * u, 0.8, 0.4]), claps(o, k, r, { people: 4, open: 3600 }), { part: 'clap', wet: 0.6 }); body(o, k, r, n * u, { n: 4, rate: 0.7, g: 0.75 }); o.room(1.6, Object.assign({}, ROOM, { g: 0.36 }));
  });
  /** Its last hit. f: Hz. hold, fade: of the deep kick, in seconds. skins: the felt on it. n, rate, lp, spread, drums: how many big drums, how
      fast they are played, how open, how far apart in time and how loud. air, long: the push of dark air. */
  function ending(o, k, r, at, f, { g = 1, hold = 0.09, fade = 0.12, drive = 2.4, skins = 0.7, knock = 0.45, n = 4, rate = 0.7, lp = 3200, spread = 0.014, drums = 0.75, thud = 0.5, air = 0.3, long = 0.3, wet = 0.7 } = {}) {
    o.lift = 1; if (hold) kicks(o, k, r, f, [[at, 0.92 * g, 1]], { hold, fade, drive, skin: skins, knock }); body(o, k, r, at, { n, rate, g: drums * g, lp, spread, bloom: air * g, long, kick: thud * g, wet });
  }
  boom('kend', 'The ending', 'Only the last hit of Four on the floor', 'last hit end original', [0.4, 1.2, 3], (o, k, r) => { const L = k.len; ending(o, k, r, 0, k.low(44, 52), { hold: 0.09 * L, fade: 0.12 * L, long: 0.3 * L }); o.room(1.6 * L, Object.assign({}, ROOM, { g: 0.36 })); });

  // ================================================================== fuller
  boom('kfull', 'Full floor boom', 'The same boom with twice the drums, and it stays a little longer', 'full fuller big fat', [0.8, 2, 5], (o, k, r) => {
    const L = k.len; ending(o, k, r, 0, k.low(42, 50), { hold: 0.2 * L, fade: 0.2 * L, n: 8, rate: 0.66, drums: 1.15, spread: 0.02, air: 0.42, long: 0.42 * L }); o.room(1.9 * L, Object.assign({}, ROOM, { g: 0.42 }));
  });
  boom('kwall', 'Wall of drums', 'A whole row of big drums on top of the kick', 'drums many row army wide war', [1, 2.4, 6], (o, k, r) => {
    const L = k.len, draw = skin(o, k, r, ['toml', 'giant', 'tom'], { rate: 0.72, lp: 2300 }); ending(o, k, r, 0, k.low(43, 51), { hold: 0.13 * L, fade: 0.17 * L, n: 9, rate: 0.72, drums: 1.35, spread: 0.034, wet: 0.9 });
    for (let i = 0; i < 9; i++) o.put(draw(1, i), r.range(0.002, 0.05), 0.42, { pan: -0.9 + (1.8 * i) / 8, wet: 0.9, as: 'tom' }); o.room(2.4 * L, Object.assign({}, ROOM, { g: 0.55, hi: 2800 }));
  });
  boom('kheavy', 'Heavy floor boom', 'Darker and thicker: every drum is tuned down', 'heavy dark thick slow giant', [1, 2.4, 6], (o, k, r) => {
    const L = k.len; ending(o, k, r, 0, k.low(38, 44), { hold: 0.26 * L, fade: 0.24 * L, drive: 2.6, skins: 0.4, n: 7, rate: 0.48, lp: 1500, drums: 1.5, spread: 0.022, thud: 0.3, air: 0.6, long: 0.5 * L }); o.room(2 * L, Object.assign({}, ROOM, { hi: 1700, dark: 0.95 }));
  });
  boom('klong', 'Long floor boom', 'It lands the same way, but the deep part stays', 'long sustained sub tail stays hold', [1.2, 2.8, 7], (o, k, r) => {
    const L = k.len; ending(o, k, r, 0, k.low(41, 48), { hold: 0.75 * L, fade: 0.38 * L, drive: 1.7, n: 5, drums: 0.9, air: 0.38, long: 0.6 * L }); o.room(1.8 * L, ROOM);
  });
  boom('kdeep', 'Lowest floor boom', 'You feel it more than you hear it', 'lowest sub deepest feel rumble', [1.2, 3, 7], (o, k, r) => {
    const L = k.len, f = k.low(32, 37); ending(o, k, r, 0, f, { hold: 0.5 * L, fade: 0.42 * L, drive: 1.5, skins: 0.2, knock: 0.25, n: 3, rate: 0.5, lp: 900, drums: 0.7, thud: 0.2, air: 0.3, long: 0.5 * L }); o.room(1.6 * L, Object.assign({}, ROOM, { hi: 1200, dark: 0.95 }));
  });
  boom('kbig', 'Big hall boom', 'The same boom in a huge hall, and you hear it leave', 'hall reverb room echo huge big space tail', [2, 4.8, 10], (o, k, r) => {
    const L = k.len; ending(o, k, r, 0, k.low(42, 50), { hold: 0.12 * L, fade: 0.2 * L, n: 6, drums: 1.1, air: 0.45, long: 0.5 * L, wet: 1.5 }); o.room(5 * L, { dark: 0.92, lo: 160, hi: 2000, g: 0.8 });
  });

  // ================================================================== bare bones
  boom('kbare', 'Bare bones', 'One deep kick. Nothing else', 'bare bones kick only simple clean naked minimal', [0.25, 0.6, 1.6], (o, k, r) => { const L = k.len; ending(o, k, r, 0, k.low(44, 53), { hold: 0.09 * L, fade: 0.11 * L, drive: 1.5, skins: 0.9, n: 0, thud: 0, air: 0 }); });
  boom('kdry', 'Dry floor boom', 'Kick and drums right in front of you, no room around them', 'dry close no reverb studio', [0.3, 0.8, 2], (o, k, r) => { const L = k.len; ending(o, k, r, 0, k.low(44, 52), { hold: 0.11 * L, fade: 0.1 * L, drive: 1.6, n: 5, rate: 0.82, drums: 1.25, spread: 0.006, air: 0.1, long: 0.08 * L, wet: 0 }); o.end = 1.2 * L; });
  boom('kshort', 'Short thump', 'Over before you can blink', 'short quick thump tight tiny', [0.12, 0.3, 0.9], (o, k, r) => { const L = k.len; ending(o, k, r, 0, k.low(48, 57), { hold: 0.035 * L, fade: 0.04 * L, drive: 1.6, skins: 0.9, n: 2, rate: 1, drums: 0.5, air: 0.12, long: 0.04, wet: 0.2 }); o.room(0.4, Object.assign({}, ROOM, { g: 0.2 })); o.end = 0.55 * L; });
  boom('ksoft', 'Soft floor boom', 'Round and gentle: it leans in, nothing knocks', 'soft gentle round calm smooth pillow', [0.8, 2, 5], (o, k, r) => {
    const L = k.len, f = k.low(41, 48); o.bass(sub({ f, from: f * 1.25, drop: 0.03, hold: 0.2 * L, fade: 0.26 * L, drive: k.hot(1.4), rise: 0.022 })); o.put(by(giants(o, k, r, { n: 4, rate: 0.55, lp: 800, spread: 0.02 })(), (t) => clamp(t / 0.03, 0, 1)), 0, 0.7, { wet: 0.8, as: 'drum' }); o.put(puff(r, 110, 520, 0.34 * L, { rise: 0.05, shared: 0.3, drive: 2 }), 0, 0.3, { wet: 0.8, as: 'air' }); o.room(1.8 * L, Object.assign({}, ROOM, { hi: 1300, dark: 0.95 }));
  });
  boom('kair', 'Kick and air', 'The deep kick, and the wind it makes', 'air wind push breath speaker', [0.8, 2, 5], (o, k, r) => {
    const L = k.len; ending(o, k, r, 0, k.low(42, 50), { hold: 0.11 * L, fade: 0.15 * L, n: 0, thud: 0.3, air: 0 }); o.put(puff(r, 95, 760, 0.42 * L, { rise: 0.012, close: 0.35 * L, shared: 0.2, drive: 2.4 }), 0.006, 0.7, { wet: 0.7, as: 'air' }); o.room(1.8 * L, Object.assign({}, ROOM, { hi: 1800 }));
  });

  // ================================================================== more than one hit
  boom('ktwo', 'Boom, boom', 'Two of them. The second one ends it', 'two double twice', [1, 2.2, 5], (o, k, r) => {
    const L = k.len, u = r.range(0.44, 0.52) * Math.sqrt(L), f = k.low(42, 50); ending(o, k, r, 0, f, { g: 0.88, n: 3, drums: 0.7, long: 0.16 }); ending(o, k, r, u, f, { hold: 0.17 * L, fade: 0.18 * L, n: 7, drums: 1.05, air: 0.4, long: 0.4 * L }); o.room(1.8 * L, ROOM);
  });
  boom('kfour', 'Last four', 'Four kicks, and the fourth one is the boom', 'four kicks bar last house groove', [1.6, 3.2, 7], (o, k, r) => {
    const L = k.len, u = r.range(0.45, 0.5) * Math.sqrt(L), f = k.low(43, 51); for (let i = 0; i < 3; i++) ending(o, k, r, i * u, f, { g: 0.78 + 0.05 * i, hold: 0.07, fade: 0.09, n: 2, drums: 0.45, thud: 0.4, air: 0.1, long: 0.1, wet: 0.35 }); ending(o, k, r, 3 * u, f, { hold: 0.18 * L, fade: 0.19 * L, n: 8, drums: 1.15, air: 0.42, long: 0.42 * L, wet: 0.8 }); o.room(1.8 * L, ROOM);
  });
  boom('kquick', 'Da-da-boom', 'Two quick ones run in, then the big one', 'triplet quick run pickup fill three', [1, 2.2, 5], (o, k, r) => {
    const L = k.len, u = r.range(0.15, 0.19) * Math.sqrt(L), f = k.low(42, 49); [0, 1].forEach((i) => ending(o, k, r, i * u, f * 1.12, { g: 0.7 + 0.1 * i, hold: 0.03, fade: 0.035, n: 2, rate: 0.95, drums: 0.7, thud: 0.4, air: 0, wet: 0.3 })); ending(o, k, r, 2 * u, f, { hold: 0.17 * L, fade: 0.2 * L, n: 7, drums: 1.1, air: 0.4, long: 0.4 * L }); o.lead = 2 * u; o.room(1.8 * L, ROOM);
  });
  boom('kclap', 'Clap, then boom', 'One clap, a breath, and it lands', 'clap hands breath silence snap', [1, 2.2, 5], (o, k, r) => {
    const L = k.len, u = r.range(0.44, 0.52) * Math.sqrt(L), f = k.low(43, 51); o.put(claps(o, k, r, { people: 6, open: 3000, wide: 0.02 })(1), 0, 0.95, { wet: 0.45, as: 'clap' }); o.put(giants(o, k, r, { n: 2, rate: 1.1, lp: 2200 })(), 0, 0.45, { wet: 0.4, as: 'drum' }); ending(o, k, r, u, f, { hold: 0.17 * L, fade: 0.18 * L, n: 6, drums: 1, air: 0.4, long: 0.4 * L }); o.lead = u; o.room(1.7 * L, ROOM);
  });
  boom('kecho', 'Boom and its echo', 'It comes back three times, each one further away', 'echo delay repeat dub far away', [1.6, 3.6, 8], (o, k, r) => {
    const L = k.len, u = r.range(0.34, 0.42) * Math.sqrt(L), f = k.low(43, 51); [1, 0.5, 0.26, 0.13].forEach((g, i) => ending(o, k, r, i * u, f, { g, hold: i ? 0.05 : 0.1, fade: i ? 0.08 : 0.13, skins: 0.7 / (1 + i), n: i ? 3 : 5, lp: 3200 / (1 + 1.1 * i), drums: 0.9, thud: i ? 0.2 : 0.5, air: 0.3, long: 0.24, wet: 0.6 + 0.5 * i })); o.room(2.2 * L, Object.assign({}, ROOM, { g: 0.5, hi: 2400 }));
  });
  }
  window.MG.fxCode.push(recipes);
  recipes(window.MG);
})();
