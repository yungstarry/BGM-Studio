/* Sound effects, the recipes: what each of them is made of. The tools are in fx-synth.js.
   A recipe gets o (where the layers go), k (the controls: k.sec and k.len are the length in seconds and compared to its usual one)
   and r (chance: every number that isn't fixed makes one version differ from the next). */
(function () {
  function recipes(MG) {
  'use strict';
  const { KINDS, FAMILIES, kit } = MG.fx;
  const { as, SR, TAU, clamp, mix, smooth, mtof, make, pair, by, sum, hiss, pink, white, wander, filter, steep, push, crush, tone, sub, saws, sine, ring, body, plate, puff, rush, bubble, play, thump, debris } = kit;
  const midi = (hz) => 69 + 12 * Math.log2(hz / 440);
  const dies = (hold, fade) => (t) => Math.exp(-Math.max(0, t - hold) / fade); // stays, then dies away
  const on = (a, b, soft = 0.004) => (t) => clamp((t - a) / soft, 0, 1) * clamp((b - t) / soft, 0, 1); // sounds between two moments
  /** Shapes a sound and moves it from side to side (pan: -1 to 1, a function of time). */
  function carry(x, env, pan) {
    for (let i = 0; i < x[0].length; i++) { const t = i / SR, e = env(t) * Math.SQRT2, a = ((clamp(pan(t), -1, 1) + 1) * Math.PI) / 4; x[0][i] *= e * Math.cos(a); x[1][i] *= e * Math.sin(a); }
    return x;
  }
  /** Several versions of a small sound, to scatter without doing the same work hundreds of times. */
  const batch = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

  let family = null;
  /** Starts a family, in front of another one if asked, or goes on with one that is there. */
  const group = (id, name, before) => { family = FAMILIES.find((f) => f.id === id); if (family) return; family = { id, name, kinds: [] }; const at = FAMILIES.findIndex((f) => f.id === before); FAMILIES.splice(at < 0 ? FAMILIES.length : at, 0, family); };
  /** sec: [shortest, usual, longest] length. knobs: the controls that do something here. uses: recordings; lufs, push: how loud it comes out; loop: it can repeat without a seam. */
  function add(id, name, say, words, sec, knobs, opt, make) { KINDS[id] = Object.assign({ id, name, say, words, sec, knobs: knobs.split(' '), family: family.id, make }, opt); family.kinds.push(id); }
  const ALL = 'bass punch tone pitch grit space', DRUMS = { uses: ['fx'] }, ORCH = { uses: ['fx', 'fxo'] }, TRUE = { uses: ['fxr'] };

  // ================================================================== booms and impacts
  group('boom', 'Booms & impacts');
  add('impact', 'Deep impact', 'A film hit with real weight', 'boom hit slam punch cinematic trailer', [0.5, 1.6, 5], ALL, Object.assign({ top: 5 }, DRUMS), (o, k, r) => {
    const f = k.low(39, 51), L = k.len;
    thump(o, 0, f, { hold: 0.13 * L, fade: 0.34 * L, drive: 1.9 });
    o.put(o.rec(r.pick(['giant', 'gran', 'tom', 'toml']), { rate: r.range(0.6, 0.88), hp: 100 }), 0, 0.8, { wet: 0.8 });
    o.snap(puff(r, r.range(900, 1900), 8000, 0.01), 0, 0.5, { wet: 0.4 });
    o.put(puff(r, 170, r.range(1400, 2600), 0.11 * L, { close: 0.1, drive: 2.5, shared: 0.3 }), 0.002, 0.32, { wet: 1 });
    const extra = r.float();
    if (extra < 0.35) o.put(o.rec('brake', { rate: r.range(0.28, 0.45), hp: 160 }), 0, 0.3, { wet: 0.8 }); else if (extra < 0.65) o.snap(o.rec('whip', { rate: r.range(0.5, 0.8), hp: 200 }), 0, 0.35, { wet: 0.6 });
    o.room(2.3 * L, { dark: 0.7, hi: 5200, g: 0.5 });
  });
  add('boom', 'Trailer boom', 'Huge, dark and long', 'deep epic cinematic big movie bass', [1, 3, 8], ALL, Object.assign({ top: 6 }, DRUMS), (o, k, r) => {
    const f = k.low(35, 44), L = k.len;
    thump(o, 0, f, { hold: 0.24 * L, fade: 0.62 * L, drive: 1.7, from: 3, drop: 0.026, knock: 0.5, short: 0.09 });
    o.put(o.rec('gran', { rate: r.range(0.55, 0.74), hp: 90 }), 0, 0.85, { wet: 1 });
    o.put(o.rec('timp', { note: midi(f * 2), hp: 95 }), 0, 0.35, { wet: 0.8 });
    o.put(puff(r, 130, r.range(800, 1500), 0.28 * L, { close: 0.25, shared: 0.2, drive: 2 }), 0.004, 0.26, { wet: 1 });
    o.snap(puff(r, 500, 3800, 0.014), 0, 0.3, { wet: 0.6 });
    o.room(4.2 * L, { dark: 0.9, lo: 170, hi: 2800, g: 0.75 });
  });
  add('slam', 'Concrete slam', 'Short, hard and heavy', 'hit punch crash wall rock dry fall', [0.3, 0.9, 3], ALL, Object.assign({ top: 3 }, DRUMS), (o, k, r) => {
    const f = k.low(47, 60), L = k.len;
    thump(o, 0, f, { hold: 0.05, fade: 0.15 * L, drive: 2.4, from: 4, drop: 0.013, knock: 0.95 });
    [[0, 1], [r.range(0.006, 0.012), 0.7], [r.range(0.017, 0.032), 0.5]].forEach(([t, g]) => o.snap(puff(r, 480, 6500, 0.011), t, 0.55 * g, { wet: 0.5, pan: r.range(-0.3, 0.3) }));
    o.put(o.rec(r.pick(['giant', 'tom', 'toml']), { rate: r.range(0.8, 1.05), hp: 120 }), 0, 0.55, { wet: 0.5 });
    o.put(puff(r, 240, 2700, 0.06 * L, { drive: 5, close: 0.05 }), 0, 0.5, { wet: 0.7 });
    debris(o, { from: 0.05, to: 0.95 * L, n: 44, lo: 500, hi: 5200, g: 0.26 });
    o.room(1.05, { dark: 0.4, hi: 6500, g: 0.45 });
  });
  add('taiko', 'War drums', 'A row of giant drums, struck together', 'taiko drum battle epic tribal hit', [0.6, 1.8, 5], ALL, Object.assign({ top: 6 }, DRUMS), (o, k, r) => {
    const f = k.low(48, 61), L = k.len, n = r.int(4, 6);
    thump(o, 0, f, { hold: 0.08 * L, fade: 0.24 * L, drive: 1.7, from: 2.6, drop: 0.02, knock: 0.6 });
    for (let i = 0; i < n; i++) o.put(o.rec(r.pick(['giant', 'tom', 'gran', 'toml', 'giant']), { rate: r.range(0.7, 1.02), hp: 88 }), i ? r.range(0.001, 0.022) : 0, r.range(0.4, 0.62), { pan: mix(-0.75, 0.75, (i + 0.5) / n), wet: 0.8 });
    o.snap(puff(r, 900, 5200, 0.008), 0, 0.3, { wet: 0.6 });
    o.room(2.3 * L, { dark: 0.6, hi: 5200, g: 0.6 });
  });
  add('metal', 'Metal slam', 'A steel door, hit very hard', 'clang industrial hit robot steel', [0.6, 2, 6], ALL, DRUMS, (o, k, r) => {
    const f = k.low(43, 55), L = k.len, base = r.range(95, 165) * k.tune;
    thump(o, 0, f, { hold: 0.08, fade: 0.26 * L, drive: 2, knock: 0.9 });
    o.put(o.rec('anvil', { rate: r.range(0.26, 0.5) * k.tune, hp: 160 }), 0, 0.5, { wet: 0.8 });
    o.put(o.rec('brake', { rate: r.range(0.35, 0.6) * k.tune, hp: 170 }), r.range(0, 0.006), 0.42, { wet: 0.8 });
    o.put(push(pair(() => ring(plate(r, base * r.range(0.99, 1.01), 1.7 * L), r)), 1.6), 0, 0.42, { wet: 0.7 });
    o.snap(puff(r, 2200, 9500, 0.008), 0, 0.5, { wet: 0.6 });
    o.room(2.6 * L, { dark: 0.35, hi: 7500, g: 0.45 });
  });
  add('blast', 'Explosion', 'A crack, a fireball, falling pieces', 'bomb blast war fire boom', [1, 3, 8], ALL, Object.assign({ top: 2 }, DRUMS), (o, k, r) => {
    const f = k.low(37, 47), L = k.len;
    thump(o, 0, f, { hold: 0.18 * L, fade: 0.42 * L, drive: 2.3, from: 3.2, drop: 0.024, knock: 0.9, short: 0.09 });
    o.snap(puff(r, 700, 9500, 0.02), 0, 0.7, { wet: 0.5 });
    o.put(puff(r, 120, 6000, 0.34 * L, { rise: 0.003, close: 0.26 * L, drive: 5, shared: 0.25 }), 0.003, 0.7, { wet: 0.6 });
    for (let i = 0, t = 0.16; i < 8; i++, t += r.range(0.09, 0.26) * L) o.put(puff(r, 130, 900 - i * 60, r.range(0.07, 0.16) * L, { rise: 0.012, drive: 4, shared: 0.2 }), t, 0.42 * Math.pow(0.78, i), { pan: r.range(-0.5, 0.5), wet: 0.7 });
    debris(o, { from: 0.2, to: 2.3 * L, n: 70, lo: 320, hi: 4200, g: 0.2 });
    o.room(2.9 * L, { dark: 0.8, hi: 3600, g: 0.5 });
  });
  add('quake', 'Earthquake', 'The ground shakes, then settles', 'rumble shake tremor disaster monster', [2, 5, 15], ALL, Object.assign({ top: 3 }, DRUMS), (o, k, r) => {
    const f = k.low(34, 42), T = k.sec, e = (t) => smooth(t / (T * 0.2)) * (1 - smooth((t - T * 0.6) / (T * 0.4))), w = wander(r, 7, T + 1);
    o.bass(tone(T, f, (t) => e(t) * (0.86 + 0.14 * w(t)), k.hot(2)), 0, 0.9);
    o.put(puff(r, 110, 440, 1, { sec: T, drive: 7, shared: 0.2, env: (t) => e(t) * (0.6 + 0.4 * w(t)) }), 0, 0.3, { wet: 0.3 });
    for (let t = 0.15; t < T * 0.92; t += r.range(0.07, 0.3)) o.put(o.rec(r.pick(['giant', 'gran', 'toml']), { rate: r.range(0.42, 0.62), hp: 95, sec: 0.8 }), t, 0.5 * e(t) * r.range(0.3, 1), { pan: r.range(-0.6, 0.6), wet: 0.4 });
    debris(o, { from: 0.2, to: T * 0.95, n: Math.round(T * 16), lo: 900, hi: 6500, g: 0.16, even: true });
    o.room(1.4, { dark: 0.8, hi: 3000, g: 0.4 });
  });
  add('punchline', 'Punchline boom', 'The boom after a joke or a hard truth', 'vine meme comedy dramatic shock reveal', [0.6, 1.6, 4], ALL, Object.assign({ top: 5 }, DRUMS), (o, k, r) => {
    const f = k.low(49, 61), L = k.len;
    thump(o, 0, f, { hold: 0.07 * L, fade: 0.27 * L, drive: 2.8, from: 2.6, drop: 0.034, knock: 0.8, short: 0.1 });
    o.put(o.rec('gran', { rate: r.range(0.9, 1.15), hp: 90 }), 0, 0.7, { wet: 1 });
    o.snap(puff(r, 320, 2400, 0.025), 0, 0.4, { wet: 1 });
    o.room(2.1 * L, { dark: 0.7, lo: 210, hi: r.range(1700, 2600), g: 1 });
  });

  // ================================================================== nothing but bass
  group('bass', 'Sub bass');
  add('drop808', '808 drop', 'Starts high, slides all the way down', 'sub bass slide trap transition', [0.5, 1.7, 5], 'bass punch pitch grit space', DRUMS, (o, k, r) => {
    const f = k.low(37, 46), T = k.sec, high = f * r.range(1.9, 2.7), part = r.range(0.55, 0.8);
    o.bass(tone(T, (t) => f * Math.pow(high / f, 1 - smooth(t / (T * part))), (t) => Math.min(1, t / 0.002) * (1 - smooth((t - T * 0.64) / (T * 0.36))), (t) => k.hot(2.7 - 0.9 * (t / T))));
    o.snap(o.rec('kick', { rate: r.range(0.9, 1.1), hp: 140 }), 0, 0.45, { wet: 0.3 }); o.snap(puff(r, 1500, 7000, 0.005), 0, 0.2);
    o.room(1, { g: 0.2 });
  });
  add('subhit', 'Sub hit', 'Tight and clean, over in a blink', 'bass thump kick punch short', [0.2, 0.5, 2], 'bass punch pitch grit space', DRUMS, (o, k, r) => {
    thump(o, 0, k.low(45, 57), { hold: 0.07 * k.len, fade: 0.1 * k.len, drive: 2.2, from: 4, drop: 0.011, knock: 0.9, short: 0.04 });
    o.snap(o.rec('kick', { rate: r.range(0.85, 1.05), hp: 130 }), 0, 0.42, { wet: 0.4 }); o.snap(puff(r, 1800, 7500, 0.005), 0, 0.2, { wet: 0.4 });
    o.room(0.8, { dark: 0.7, g: 0.3 });
  });
  add('subdrop', 'Sub drop', 'The floor falls away', 'bass fall transition deep slide down', [1, 2.8, 8], ALL, DRUMS, (o, k, r) => {
    const f = k.low(37, 45), T = k.sec, bend = r.range(0.6, 0.95);
    o.bass(tone(T, (t) => f * 2.1 * Math.pow(0.8 / 2.1, Math.pow(t / T, bend)), (t) => Math.min(1, t / 0.006) * (1 - smooth((t - T * 0.52) / (T * 0.48))), k.hot(1.8)));
    o.snap(o.rec('gran', { rate: 0.8, hp: 110 }), 0, 0.4, { wet: 0.8 });
    o.put(puff(r, 170, 2800, T * 0.28, { close: T * 0.2, shared: 0.2, drive: 1.5 }), 0, 0.17, { wet: 0.8 });
    o.room(2.4 * k.len, { dark: 0.9, hi: 2600, g: 0.5 });
  });
  add('growl', 'Bass growl', 'It talks back', 'dubstep wobble wub monster synth', [0.4, 1.4, 4], ALL, {}, (o, k, r) => {
    const f = k.low(43, 55), T = k.sec, parts = r.int(2, 4), speeds = batch(parts, () => r.pick([1, 2, 3, 4, 6])), move = (t) => { const p = clamp(t / T, 0, 0.9999) * parts, i = Math.floor(p); return 0.5 - 0.5 * Math.cos((p - i) * speeds[i] * TAU); }, env = (t) => on(0, T, 0.012)(t), up = r.range(1.4, 3.1);
    const x = pair((c) => {
      const raw = push(sum([saws(T, f, [-5, 6], r), 0.6], [saws(T, f * 2, [c ? 9 : -9], r, 0.4), 0.5], [sine(T, f * 2, () => 1, [up, (t) => 1 + 3.5 * move(t)]), 0.7]), 3);
      return push(sum([filter(raw.slice(), 'bp', (t) => 220 + 950 * move(t), 2.4), 1], [filter(raw.slice(), 'bp', (t) => 750 + 2700 * move(t), 3), 0.7], [filter(raw, 'lp', 700), 0.25]), 2.2);
    });
    o.put(by(steep(x, 'hp', 110), env), 0, 0.62, { wet: 0.2, as: 'synth' });
    o.bass(tone(T, f, (t) => env(t) * (0.72 + 0.28 * move(t)), k.hot(2)));
    o.room(0.9, { dark: 0.5, g: 0.35 });
  });
  add('pulses', 'Bass pulses', 'A deep, even heartbeat of a machine', 'throb beat tension sub repeat', [1, 2.4, 10], ALL, DRUMS, (o, k, r) => {
    const f = k.low(41, 52), n = Math.max(2, Math.round(k.sec / r.pick([0.4, 0.6, 0.6, 0.8]))), gap = k.sec / n, skin = r.pick(['giant', 'gran', 'toml']);
    for (let i = 0; i < n; i++) {
      const g = i % 4 === 0 ? 1 : i % 2 ? 0.74 : 0.86, room = Math.min(0.16, gap * 0.24);
      thump(o, i * gap, f, { hold: 0.05, fade: room, drive: 1.9, from: 2.6, knock: 0.6, g });
      o.put(o.rec(skin, { take: 0, rate: 0.62, hp: 100, sec: 0.6 }), i * gap, 0.34 * g, { wet: 0.6 });
    }
    o.room(1.6, { dark: 0.8, hi: 3000, g: 0.45 });
  });
  add('swell', 'Bass swell', 'Grows out of nothing, then stops dead', 'rise build tension sub grow', [0.5, 2, 8], ALL, {}, (o, k, r) => {
    const f = k.low(42, 54), T = k.sec, up = r.range(0, 0.35);
    o.bass(tone(T, (t) => f * Math.pow(2, up * Math.pow(t / T, 2)), (t) => Math.pow(t / T, 2.2) * on(-1, T, 0.012)(t), (t) => k.hot(1.2 + 3 * (t / T))));
    o.put(by(steep(pair((c) => filter(saws(T, f * 2, [-7, 5, c ? 11 : -12], r), 'lp', (t) => 160 + 2000 * Math.pow(t / T, 3))), 'hp', 115), (t) => Math.pow(t / T, 2.8) * on(-1, T, 0.012)(t)), 0, 0.4, { wet: 0.5 });
    o.room(1.2, { dark: 0.7, g: 0.35 }); o.lead = T;
  });
  add('stab', 'Bass stab', 'One short, dirty synth hit', 'synth hit reese electronic', [0.25, 0.7, 2], ALL, {}, (o, k, r) => {
    const f = k.low(41, 55), L = k.len, bright = r.range(1800, 5200);
    thump(o, 0, f, { hold: 0.12 * L, fade: 0.14 * L, drive: 2, from: 1.6, drop: 0.01, knock: 0.35 });
    o.put(by(steep(push(pair((c) => filter(sum([saws(1.3 * L, f * 2, [-11, 3, c ? 13 : -4], r), 1], [saws(1.3 * L, f * 4, [c ? 6 : -7], r, r.pick([0.25, 0.5])), 0.4]), 'lp', (t) => 200 + bright * Math.exp(-t / (0.12 * L)), 1.6)), 2.6), 'hp', 115), (t) => Math.min(1, t / 0.002) * dies(0.15 * L, 0.09 * L)(t)), 0, 0.6, { wet: 0.35 });
    o.room(1.1, { dark: 0.5, g: 0.35 });
  });
  add('rumble', 'Deep rumble', 'A low, steady tension. Loops', 'drone hum sub ominous background', [3, 8, 20], 'bass tone pitch grit', { top: 4, loop: true, lufs: -19 }, (o, k, r) => {
    const f = k.fit(k.low(38, 47)), T = k.sec, turn = 1 + Math.floor(T / 7), a = r.float() * TAU;
    o.bass(tone(T, f, (t) => 0.86 + 0.1 * Math.cos((TAU * turn * t) / T + a), k.hot(1.8), true), 0, 1);
    const w = wander(r, 0.7, T * 1.3); o.put(puff(r, 105, 300, 1, { sec: T * 1.25, drive: 6, shared: 0.15, env: (t) => 0.8 + 0.2 * w(t) }), 0, 0.12); o.put(puff(r, 300, 900, 1, { sec: T * 1.25, shared: 0.1, env: (t) => 0.7 + 0.3 * w(t + 1) }), 0, 0.035);
  });

  // ================================================================== whooshes
  group('whoosh', 'Whooshes');
  const AIR = { lufs: -15, push: 1 };
  add('swish', 'Quick swish', 'Text flying in, a fast cut', 'swoosh transition text title short', [0.12, 0.3, 1], 'tone pitch space', { lufs: -17, push: 0 }, (o, k, r) => {
    const T = k.sec, side = r.pick([-1, 1]), pan = [-0.8 * side, 0.8 * side], t = k.tune, at = r.range(0.4, 0.62);
    o.put(rush(r, T, { lo: 850 * t, hi: r.range(3600, 6200) * t, at, q: 1.1, up: 1.6, down: 1.3, shake: 0.1, pan }), 0, 1, { wet: 0.3 });
    o.put(rush(r, T, { lo: 2600 * t, hi: 9500 * t, at: at + 0.04, q: 0.8, up: 1.8, down: 1.2, shake: 0.1, pan }), 0, 0.5, { wet: 0.3 });
    o.room(0.9, { dark: 0.3, lo: 400, g: 0.35 }); o.lead = T * at;
  });
  add('whoosh', 'Classic whoosh', 'From one shot to the next', 'swoosh transition pass cut slide', [0.3, 0.8, 3], ALL.replace('punch ', ''), AIR, (o, k, r) => {
    const T = k.sec, side = r.pick([-1, 1]), pan = [-0.8 * side, 0.8 * side], t = k.tune, at = r.range(0.48, 0.62);
    o.put(rush(r, T, { lo: 130 * t, hi: 640 * t, at, q: 0.6, drive: 1.5, pan }), 0, 0.7, { wet: 0.3 });
    o.put(rush(r, T, { lo: 340 * t, hi: r.range(2000, 3400) * t, at, q: 0.8, pan }), 0, 0.9, { wet: 0.3 });
    o.put(rush(r, T, { lo: 1900 * t, hi: 7600 * t, at: at + 0.03, q: 0.6, pan }), 0, 0.42, { wet: 0.4 });
    o.bass(tone(T, (x) => 58 * t * (1.12 - 0.24 * (x / T)), (x) => Math.pow(Math.sin(Math.PI * Math.pow(x / T, Math.log(0.5) / Math.log(at))), 2.5), 1.6), 0, 0.4);
    o.room(1.4, { dark: 0.5, g: 0.35 }); o.lead = T * at;
  });
  add('heavy', 'Heavy whoosh', 'Something big goes by, close', 'swoosh low bass pass giant trailer', [0.5, 1.2, 4], ALL.replace('punch ', ''), { push: 1 }, (o, k, r) => {
    const T = k.sec, side = r.pick([-1, 1]), pan = [-0.65 * side, 0.65 * side], t = k.tune, at = r.range(0.52, 0.64), f = k.low(47, 60);
    o.bass(tone(T, (x) => f * (1.14 - 0.26 * smooth(x / T)), (x) => Math.pow(Math.sin(Math.PI * Math.pow(x / T, Math.log(0.5) / Math.log(at))), 1.8), k.hot(2)), 0, 0.85);
    o.put(rush(r, T, { lo: 110 * t, hi: 430 * t, at, q: 0.55, drive: 3, shake: 0.3, pan }), 0, 0.85, { wet: 0.4 });
    o.put(rush(r, T, { lo: 260 * t, hi: r.range(1400, 2400) * t, at, q: 0.7, drive: 1.5, pan }), 0, 0.6, { wet: 0.4 });
    o.put(rush(r, T, { lo: 1500 * t, hi: 6000 * t, at: at + 0.03, q: 0.5, pan }), 0, 0.2, { wet: 0.5 });
    o.room(2.1, { dark: 0.7, g: 0.45 }); o.lead = T * at;
  });
  add('airy', 'Soft whoosh', 'Slow, light and wide', 'swoosh gentle dreamy wind soft transition', [0.8, 2, 6], 'tone pitch space', { lufs: -19, push: 0 }, (o, k, r) => {
    const T = k.sec, side = r.pick([-1, 1]), t = k.tune, at = r.range(0.45, 0.6), pan = [-0.5 * side, 0.5 * side];
    o.put(rush(r, T, { lo: 480 * t, hi: r.range(1800, 2800) * t, at, q: 0.5, up: 1.7, down: 1.5, hz: 6, pan }), 0, 0.8, { wet: 0.7 });
    o.put(rush(r, T, { lo: 2600 * t, hi: 8800 * t, at: at + 0.05, q: 0.45, up: 1.7, down: 1.5, hz: 8, shared: 0.1, pan }), 0, 0.6, { wet: 0.8 });
    o.room(3, { dark: 0.4, lo: 300, hi: 9000, g: 0.7 }); o.lead = T * at;
  });
  add('firewhoosh', 'Fire whoosh', 'A flame rushes past', 'flame burn torch dragon', [0.5, 1.2, 4], ALL.replace('punch ', ''), AIR, (o, k, r) => {
    const T = k.sec, t = k.tune, at = r.range(0.35, 0.55), side = r.pick([-1, 1]), pan = [-0.5 * side, 0.5 * side];
    o.bass(tone(T, 52 * t, (x) => Math.pow(Math.sin(Math.PI * Math.pow(x / T, Math.log(0.5) / Math.log(at))), 2), 1.8), 0, 0.4);
    o.put(rush(r, T, { lo: 120 * t, hi: 900 * t, at, q: 0.5, up: 1.3, down: 1.5, drive: 3, shake: 0.85, hz: 24, pan }), 0, 0.8, { wet: 0.3 });
    o.put(rush(r, T, { lo: 500 * t, hi: 3400 * t, at, q: 0.5, up: 1.4, down: 1.4, drive: 2, shake: 0.85, hz: 37, pan }), 0, 0.55, { wet: 0.3 });
    debris(o, { from: 0.1 * T, to: T, n: Math.round(26 * T), lo: 1500, hi: 7000, g: 0.3, even: true, wet: 0.2 });
    o.room(1.3, { dark: 0.6, g: 0.3 }); o.lead = T * at;
  });
  add('slice', 'Sword slice', 'A blade through the air', 'knife cut steel ninja sharp swipe', [0.2, 0.45, 1.5], 'tone pitch space', { lufs: -17, push: 0 }, (o, k, r) => {
    const T = k.sec, t = k.tune, at = 0.42, f = r.range(2100, 3100) * t, pan = r.chance(0.5) ? [-0.7, 0.7] : [0.7, -0.7];
    o.put(rush(r, T, { lo: 2300 * t, hi: 8800 * t, at, q: 1.5, up: 1.5, down: 1.2, shake: 0.05, pan }), 0, 1, { wet: 0.3 });
    o.put(rush(r, T, { lo: 850 * t, hi: 4300 * t, at, q: 1, up: 1.6, down: 1.3, shake: 0.05, pan }), 0, 0.5, { wet: 0.3 });
    const steel = pair(() => ring([[f, 1, 0.7], [f * 1.506, 0.7, 0.55], [f * 2.02, 0.5, 0.45], [f * 2.76, 0.4, 0.35], [f * 3.41, 0.25, 0.25]].map(([a, b, c]) => [a * r.range(0.998, 1.002), b, c * k.len]), r));
    o.put(by(steel, (x) => smooth(x / 0.03)), T * at * 0.8, 0.12, { wet: 0.8, as: 'metal' });
    o.room(1.3, { dark: 0.1, lo: 700, hi: 12000, g: 0.4 }); o.lead = T * at;
  });
  add('flyby', 'Fly-by', 'It comes, it passes, it’s gone', 'plane jet car pass doppler speed ship', [0.8, 2.2, 6], ALL.replace('punch ', ''), AIR, (o, k, r) => {
    const T = k.sec, at = r.range(0.46, 0.58), v = r.range(5, 9), x = (t) => (t / T - at) * v, d = (t) => Math.sqrt(1 + x(t) * x(t)), pitch = (t) => 1 - 0.17 * (x(t) / d(t)), near = (t) => Math.pow(1 / d(t), 1.5) * smooth(t / (T * 0.2)) * smooth((T - t) / (T * 0.2)), side = r.pick([-1, 1]), pan = (t) => (0.85 * side * x(t)) / d(t), f = r.range(85, 160) * k.tune, jet = r.chance(0.5);
    const motor = filter(push(pair((c) => saws(T, (t) => f * pitch(t), [-7, 4, c ? 12 : -13], r)), 2), 'lp', (t) => 260 + 4200 * near(t)); steep(motor, 'hp', 100);
    o.put(carry(motor, near, pan), 0, jet ? 0.25 : 0.6, { wet: 0.3 });
    if (jet) o.put(carry(pair(() => sine(T, (t) => f * 21 * pitch(t), () => 1, [1.5, 1.1])), near, pan), 0, 0.05, { wet: 0.4 });
    o.put(carry(filter(pair(() => pink(T, r)), 'bp', (t) => (420 + 1900 * near(t)) * pitch(t) * k.tune, 0.5), near, pan), 0, jet ? 1.5 : 0.9, { wet: 0.4 });
    o.bass(tone(T, (t) => 54 * k.tune * pitch(t), (t) => near(t), k.hot(1.8)), 0, 0.5);
    o.room(2, { dark: 0.6, g: 0.3 }); o.lead = T * at;
  });
  add('whooshhit', 'Whoosh and hit', 'The full title move: air, then impact', 'transition swoosh boom logo title reveal', [0.8, 2, 6], ALL, Object.assign({ push: 2.2 }, DRUMS), (o, k, r) => {
    const T = Math.min(1.6, k.sec * 0.38), t = k.tune, pan = r.chance(0.5) ? [-0.8, 0] : [0.8, 0], f = k.low(41, 53), L = k.len;
    o.put(rush(r, T, { lo: 150 * t, hi: 900 * t, at: 0.94, up: 2.4, q: 0.6, drive: 2, pan }), 0, 0.55, { wet: 0.3 });
    o.put(rush(r, T, { lo: 500 * t, hi: 6500 * t, at: 0.95, up: 2.8, q: 0.7, pan }), 0, 0.6, { wet: 0.3 });
    o.at = T; o.lead = T;
    thump(o, 0, f, { hold: 0.12 * L, fade: 0.3 * L, drive: 2 });
    o.put(o.rec(r.pick(['giant', 'gran', 'toml']), { rate: r.range(0.65, 0.9), hp: 100 }), 0, 0.75, { wet: 0.8 });
    o.snap(puff(r, 1200, 8500, 0.01), 0, 0.5, { wet: 0.5 }); o.put(puff(r, 180, 2200, 0.1 * L, { close: 0.1, drive: 2.5 }), 0, 0.3, { wet: 1 });
    o.room(2.2 * L, { dark: 0.6, hi: 6000, g: 0.5 });
  });

  // ================================================================== risers: the lead-in to a moment
  group('riser', 'Risers');
  const UP = { lufs: -13, push: 1.5 };
  add('riser', 'Noise riser', 'Air and synths, climbing to the drop', 'build up tension transition edm uplifter', [0.8, 4, 16], 'bass tone pitch grit space', UP, (o, k, r) => {
    const T = k.sec, f = k.low(41, 52), base = mtof(k.note(50)), climb = r.pick([1, 1.5, 2]), cut = on(-1, T, 0.01); let a = 0;
    const pulse = make(T, (t) => { const p = t / T; a += (3 + 15 * p * p) / SR; return 1 - 0.4 * p * (0.5 - 0.5 * Math.cos(TAU * a)); }), shake = (t) => pulse[Math.min(pulse.length - 1, Math.round(t * SR))];
    const air = pair(() => pink(T, r)); filter(air, 'bp', (t) => 230 * Math.pow(42, Math.pow(t / T, 1.2)) * k.tune, 1.1); push(air, 1);
    o.put(by(air, (t) => Math.pow(t / T, 2.1) * shake(t) * cut(t)), 0, 0.75, { wet: 0.3 });
    o.put(by(steep(filter(pair((c) => saws(T, (t) => base * Math.pow(2, climb * Math.pow(t / T, 1.5)), [-13, -5, 1, 7, c ? 15 : -16], r)), 'lp', (t) => 260 + 7000 * Math.pow(t / T, 2)), 'hp', 130), (t) => Math.pow(t / T, 1.8) * shake(t) * cut(t)), 0, 0.42, { wet: 0.3 });
    o.bass(tone(T, (t) => f * Math.pow(2, Math.pow(t / T, 1.5)), (t) => Math.pow(t / T, 2) * cut(t), (t) => 1.3 + 2 * (t / T)), 0, 0.45);
    o.room(1.6, { dark: 0.3, lo: 300, g: 0.4 }); o.lead = T;
  });
  add('tension', 'Tension strings', 'A string section that slides upwards', 'horror violin build suspense scary orchestra', [1, 4, 12], 'bass tone pitch space', Object.assign({}, ORCH, UP), (o, k, r) => {
    const T = k.sec, start = k.note(62), n = 9, f = k.low(41, 52), cut = on(-1, T, 0.03);
    for (let i = 0; i < n; i++) {
      const a = start + r.range(-7, 7), climb = r.range(6, 15), bend = r.range(1.2, 2.2);
      o.put(by(o.rec('trem', { note: a, rate: (t) => Math.pow(2, (climb * Math.pow(t / T, bend)) / 12), sec: T, long: T * 2.6 + 0.5, hp: 190 }), (t) => Math.pow(smooth(t / (T * 0.3)), 0.6) * (0.25 + 0.75 * Math.pow(t / T, 1.7)) * cut(t)), 0, 0.5, { pan: mix(-0.8, 0.8, i / (n - 1)), wet: 0.6 });
    }
    o.bass(tone(T, f, (t) => Math.pow(t / T, 2) * cut(t), (t) => 1.3 + 1.6 * (t / T)), 0, 0.4);
    o.room(2.4, { dark: 0.5, g: 0.55 }); o.lead = T;
  });
  add('revcym', 'Reverse cymbal', 'A crash that runs backwards into the beat', 'swell build transition cymbal suck', [0.5, 2.2, 8], 'tone pitch space', Object.assign({}, DRUMS, { lufs: -14, push: 1 }), (o, k, r) => {
    const T = k.sec, id = T > 3.2 ? r.pick(['cym', 'cym', 'gong']) : r.pick(['cym', 'crash', 'cym']), long = { cym: 5.6, crash: 3.4, gong: 7.4 }[id], rate = Math.min(r.range(0.8, 1.08) * k.tune, long / T);
    o.put(by(o.rec(id, { rate, from: Math.min(long, T * rate), sec: T, back: true, hp: 160 }), (t) => Math.pow(t / T, 0.9) * on(-1, T, 0.006)(t)), 0, 1, { wet: 0.35 });
    if (T > 1) o.put(by(filter(pair(() => pink(T, r)), 'hp', 3500), (t) => Math.pow(t / T, 3) * on(-1, T, 0.006)(t)), 0, 0.25, { wet: 0.3 });
    o.room(1.6, { dark: 0.3, lo: 350, hi: 11000, g: 0.4 }); o.lead = T;
  });
  group('build', 'Drum builds'); // the first of them; the others are in fx-drums.js
  add('drumbuild', 'Drum build', 'Slow, faster, faster still, then the drop', 'snare roll build up edm riser drums', [1, 4, 16], ALL, Object.assign({}, DRUMS, { push: 1.5 }), (o, k, r) => {
    const T = k.sec, u = T / 8, gap = r.chance(0.35) ? u / 2 : 0, hits = [], low = r.chance(0.5), f = k.low(47, 58);
    for (let i = 0; i < 8; i++) { const n = i < 4 ? 1 : i < 6 ? 2 : i < 7 ? 4 : 8; for (let j = 0; j < n; j++) hits.push((i + j / n) * u); }
    for (const [i, t] of hits.entries()) {
      if (t > T - gap - 0.01) break;
      const p = t / T, g = 0.3 + 0.7 * p * p;
      o.put(o.rec(p > 0.45 || !low ? 'snare' : 'tom', { take: i, rate: (0.96 + 0.24 * p) * k.tune, hp: 140 }), t, 0.62 * g, { wet: 0.4 });
      o.put(o.rec('snr', { take: i, rate: 1 + 0.25 * p, hp: 250 }), t + 0.002, 0.25 * g, { wet: 0.4 });
      if (i < 8) thump(o, t, f, { hold: 0.03, fade: 0.07, drive: 1.9, knock: 0.6, g: 0.6 * g });
    }
    o.put(by(filter(pair(() => pink(T, r)), 'bp', (t) => 500 * Math.pow(14, t / T), 0.8), (t) => Math.pow(t / T, 2.6) * on(-1, T - gap, 0.01)(t)), 0, 0.5, { wet: 0.3 });
    o.room(1.3, { dark: 0.4, lo: 260, g: 0.3 }); o.lead = T;
  });
  group('riser');
  add('siren', 'Siren riser', 'An alarm that climbs', 'rave alarm build up warning edm', [1, 3.2, 12], 'tone pitch grit space', Object.assign({}, UP, { lufs: -15 }), (o, k, r) => {
    const T = k.sec, base = mtof(k.note(57)), saw = r.chance(0.5); let a = 0;
    const lfo = make(T, (t) => { a += (1.1 + 6.5 * Math.pow(t / T, 2)) / SR; const p = a % 1; return saw ? p : 0.5 - 0.5 * Math.cos(TAU * p); }), at = (t) => lfo[Math.min(lfo.length - 1, Math.round(t * SR))], hz = (t) => base * Math.pow(2, 1.6 * Math.pow(t / T, 1.2) + 0.75 * at(t));
    o.put(by(filter(push(pair((c) => sum([saws(T, hz, [c ? 7 : -8], r), 1], [saws(T, (t) => hz(t) * 0.5, [c ? -5 : 4], r, 0.5), 0.5])), 1.6), 'lp', (t) => 900 + 6500 * (t / T)), (t) => Math.pow(t / T, 1.3) * on(-1, T, 0.012)(t)), 0, 0.6, { wet: 0.5 });
    o.room(1.9, { dark: 0.3, lo: 300, g: 0.45 }); o.lead = T;
  });
  add('shepard', 'Endless riser', 'Seems to climb for ever', 'shepard tone tension infinite suspense dunkirk', [2, 8, 20], 'tone pitch grit space', Object.assign({}, UP, { lufs: -16 }), (o, k, r) => {
    const T = k.sec, turn = r.range(3.6, 5.2), base = mtof(k.note(28)), V = 8;
    o.put(by(pair((c) => {
      const d = new Float32Array(Math.round(T * SR)), ph = new Float64Array(V).map(() => r.float()), off = r.float() * 0.004;
      for (let v = 0; v < V; v++) { let p = ph[v], q = 0, g = 0; for (let i = 0; i < d.length; i++) { if ((i & 31) === 0) { const x = (v + i / SR / turn) % V, f = base * Math.pow(2, x) * (1 + off); q = f / SR; g = Math.exp(-0.5 * Math.pow((x - 4) / 1.55, 2)) * smooth(x * 1.5) * smooth((V - x) * 1.5); } p += q; const s = Math.sin(TAU * p); d[i] += g * (s + 0.35 * Math.sin(2 * TAU * p) + 0.16 * Math.sin(3 * TAU * p)); } }
      return d;
    }), (t) => (0.2 + 0.8 * Math.pow(t / T, 1.4)) * smooth(t / Math.min(1, T * 0.2)) * on(-1, T, 0.015)(t)), 0, 0.4, { wet: 0.5 });
    o.floor = 60; o.room(2.6, { dark: 0.4, g: 0.45 }); o.lead = T;
  });
  add('subrise', 'Sub riser', 'Pressure from below', 'bass build up low tension', [0.8, 3, 10], ALL.replace('punch ', ''), { push: 1.5 }, (o, k, r) => {
    const f = k.low(37, 46), T = k.sec, up = r.range(0.9, 1.35), bend = r.range(1.2, 2), cut = on(-1, T, 0.012), hz = (t) => f * Math.pow(2, up * Math.pow(t / T, bend));
    o.bass(tone(T, hz, (t) => Math.pow(t / T, 1.1) * cut(t), (t) => k.hot(1.3 + 3 * (t / T))));
    o.put(by(steep(push(pair((c) => filter(saws(T, (t) => hz(t) * 2, [-8, 6, c ? 13 : -14], r), 'lp', (t) => 200 + 2400 * Math.pow(t / T, 2.4))), 2), 'hp', 120), (t) => Math.pow(t / T, 2.4) * cut(t)), 0, 0.38, { wet: 0.4 });
    o.room(1.4, { dark: 0.7, g: 0.35 }); o.lead = T;
  });
  add('faster', 'Faster and faster', 'A clock that runs away', 'tick clock countdown tension time accelerate', [1.5, 5, 15], 'bass tone pitch space', Object.assign({}, DRUMS, { lufs: -18, push: 0 }), (o, k, r) => {
    const T = k.sec, a = r.range(1.6, 2.4), b = r.range(16, 24), f = r.range(1700, 2600) * k.tune, wood = r.chance(0.5), low = k.low(48, 58), c = Math.log(b / a);
    // equal ratios between the gaps: the times follow from how fast the ticks have become
    const total = (a * T * (b / a - 1)) / c; for (let i = 0; i <= total; i++) {
      const t = (T / c) * Math.log(1 + (i * c) / (a * T)); if (t > T - 0.02) break;
      const p = t / T, g = 0.35 + 0.65 * p, up = 1 + 0.35 * p * p;
      o.put(sum([ring([[f * up, 1, 0.03], [f * 1.62 * up, 0.7, 0.022], [f * 2.71 * up, 0.5, 0.014]], r), 0.5], [ring([[330 * up, 1, 0.05], [560 * up, 0.5, 0.04]], r), i % 2 ? 0.2 : 0.35]), t, g, { pan: i % 2 ? 0.25 : -0.25, wet: 0.35 });
      if (wood) o.put(o.rec(i % 2 ? 'claves' : 'wood', { rate: 1.1 * up, hp: 400 }), t, 0.3 * g, { wet: 0.35 });
      if (i % 2 === 0) thump(o, t, low, { hold: 0.012, fade: 0.035, from: 1.8, knock: 0.4, g: 0.4 * g });
    }
    o.room(1.3, { dark: 0.4, lo: 300, g: 0.4 }); o.lead = T;
  });

  // ================================================================== drops and stops
  group('fall', 'Drops & stops');
  add('downer', 'Downer', 'All the energy falls away', 'downlifter fall transition edm release', [0.8, 2.6, 10], ALL, { push: 1 }, (o, k, r) => {
    const T = k.sec, f = k.low(38, 47), base = mtof(k.note(69)), fall = r.range(2, 3.2);
    thump(o, 0, f * 1.4, { hold: 0.03, fade: 0.1, knock: 0.6, g: 0.5 });
    o.bass(tone(T, (t) => f * Math.pow(2, 1 - Math.pow(t / T, 0.7) * 1.25), (t) => Math.min(1, t / 0.01) * (1 - smooth((t - T * 0.4) / (T * 0.6))), k.hot(1.7)), 0, 0.7);
    o.put(by(steep(filter(pair((c) => saws(T, (t) => base * Math.pow(2, -fall * Math.pow(t / T, 0.75)), [-12, -4, 3, c ? 14 : -15], r)), 'lp', (t) => 180 + 6500 * Math.exp((-3.4 * t) / T)), 'hp', 120), (t) => Math.pow(1 - t / T, 1.3)), 0, 0.42, { wet: 0.5 });
    o.put(by(filter(pair(() => pink(T, r)), 'bp', (t) => 240 + 7500 * Math.exp((-4 * t) / T), 0.8), (t) => Math.pow(1 - t / T, 1.5)), 0, 0.8, { wet: 0.5 });
    o.room(2.2, { dark: 0.6, g: 0.45 });
  });
  add('fallhit', 'Fall and hit', 'Drops, drops, and lands', 'downer impact transition boom landing', [1.2, 3, 8], ALL, DRUMS, (o, k, r) => {
    const T = k.sec * 0.5, f = k.low(40, 50), L = k.len, base = mtof(k.note(74)), way = (t) => Math.pow(t / T, 1.4);
    o.put(by(steep(filter(pair((c) => saws(T, (t) => base * Math.pow(2, -2.6 * way(t)), [-10, 2, c ? 13 : -14], r)), 'lp', (t) => 700 + 4500 * (1 - t / T)), 'hp', 130), (t) => (0.25 + 0.75 * (t / T)) * smooth(t / 0.15) * on(-1, T, 0.01)(t)), 0, 0.26, { wet: 0.5 });
    o.put(by(filter(pair(() => pink(T, r)), 'bp', (t) => 5000 * Math.pow(0.07, way(t)), 0.9), (t) => Math.pow(t / T, 1.4) * on(-1, T, 0.01)(t)), 0, 0.7, { wet: 0.4 });
    o.at = T; o.lead = T;
    thump(o, 0, f, { hold: 0.14 * L, fade: 0.34 * L, drive: 2 }); o.put(o.rec(r.pick(['gran', 'giant']), { rate: 0.7, hp: 100 }), 0, 0.8, { wet: 0.9 }); o.snap(puff(r, 1000, 8000, 0.011), 0, 0.45, { wet: 0.5 });
    o.room(2.6 * L, { dark: 0.7, hi: 5000, g: 0.55 });
  });
  add('tapestop', 'Tape stop', 'The music slows down until it stops', 'vinyl stop slow down pause freeze', [0.4, 1.1, 3], 'bass tone pitch grit', { lufs: -14, push: 1 }, (o, k, r) => {
    const T = k.sec, m = k.note(48), third = r.chance(0.5) ? 3 : 4, chord = [0, 7, 12, 12 + third, 19], hold = Math.min(0.25, T * 0.22), beat = r.range(0.22, 0.32), f = k.low(43, 55);
    const music = pair((c) => { const x = filter(sum(...chord.map((s) => [saws(T, mtof(m + s), [c ? 6 : -5, c ? -9 : 10], r), 0.2])), 'lp', 2600), h = hiss(r); for (let i = 0; i < x.length; i++) { const t = i / SR, p = t % beat; x[i] += 0.35 * h() * Math.exp(-p / 0.02) * (Math.floor(t / beat) % 2 ? 1 : 0.4); } return x; });
    const speed = (t) => (t < hold ? 1 : Math.pow(Math.max(0, 1 - (t - hold) / (T - hold)), 0.85)), env = (t) => Math.min(1, t / 0.004) * Math.pow(speed(t), 0.35) * on(-1, T, 0.02)(t);
    o.put(by(steep(music.map((d) => play(d, speed, { sec: T })), 'hp', 110), env), 0, 0.9);
    o.bass(tone(T, (t) => Math.max(28, f * 1.5 * speed(t)), (t) => env(t) * smooth(speed(t) * 2.2), k.hot(1.8)), 0, 0.6);
  });
  add('scratch', 'Record scratch', 'Wait. What?', 'dj vinyl turntable stop funny pause', [0.3, 0.8, 2.4], 'tone pitch grit', Object.assign({}, ORCH, { lufs: -14, push: 1 }), (o, k, r) => {
    const T = k.sec, moves = r.pick([[[0.14, 3.2], [0.12, -3.6], [0.1, 4], [0.12, -3.2], [0.52, 0.8]], [[0.2, 5], [0.24, -4.2], [0.56, 1.6]], [[0.1, 3], [0.1, -3], [0.1, 3.4], [0.1, -3.4], [0.16, 4.4], [0.44, -1.1]]]), all = moves.reduce((a, m) => a + m[0], 0);
    const src = o.rec('stac', { note: k.note(58), hp: 0 }), h = pair(() => white(1.2, r)); src.forEach((d, c) => { for (let i = 0; i < d.length; i++) d[i] = d[i] * 1.2 + h[c][i] * 0.05 + 0.4 * Math.sin((TAU * 300 * i) / SR) * Math.exp(-i / SR / 0.3); });
    let p = 0.12 * SR; const speed = (t) => { let a = (t / T) * all, i = 0; while (i < moves.length - 1 && a > moves[i][0]) a -= moves[i++][0]; const q = clamp(a / moves[i][0], 0, 1); return moves[i][1] * Math.sin(Math.PI * q); };
    const x = pair(() => new Float32Array(Math.round(T * SR))), n = hiss(r);
    for (let i = 0; i < x[0].length; i++) { const v = speed(i / SR); p = clamp(p + v, 2, src[0].length - 4); const j = Math.floor(p), q = p - j, a = Math.min(1, Math.abs(v) * 0.9); for (const c of [0, 1]) x[c][i] = (src[c][j] + (src[c][j + 1] - src[c][j]) * q) * a + n() * 0.05 * a; }
    o.put(by(steep(push(x, 2), 'hp', 260), on(0, T, 0.004)), 0, 0.9);
  });
  add('powerdown', 'Power down', 'The machine dies', 'shut down off robot fail energy', [0.8, 2.4, 8], ALL.replace('punch ', ''), Object.assign({}, DRUMS, { lufs: -14, push: 1 }), (o, k, r) => {
    const T = k.sec, top = r.range(190, 330) * k.tune, bend = r.range(0.7, 1.1), hz = (t) => 16 + top * Math.pow(Math.max(0, 1 - t / T), 1 + bend), env = (t) => Math.min(1, t / 0.02) * (0.35 + 0.65 * (1 - t / T)) * on(-1, T, 0.05)(t);
    o.put(by(steep(push(pair((c) => filter(sum([saws(T, hz, [c ? 8 : -7], r), 0.8], [saws(T, (t) => hz(t) * 2.01, [0], r, 0.3), 0.4], [sine(T, (t) => hz(t) * 6.02, (t) => 1 - t / T, [0.5, 1.2]), 0.3]), 'lp', (t) => 120 + hz(t) * 9)), 2), 'hp', 95), env), 0, 0.6, { wet: 0.4 });
    o.bass(tone(T, (t) => Math.max(29, Math.min(75, hz(t) / 2)), (t) => env(t) * (1 - smooth((t - T * 0.6) / (T * 0.4))), k.hot(1.8)), 0, 0.7);
    o.put(o.rec('giant', { rate: 1.3, hp: 180, lp: 1800 }), T * 0.96, 0.16, { wet: 0.8 });
    o.room(1.2, { dark: 0.6, g: 0.4 });
  });
  add('lightsout', 'Lights out', 'A heavy switch, then darkness', 'switch power off dark thriller breaker', [0.8, 2, 5], ALL, DRUMS, (o, k, r) => {
    const f = k.low(46, 57), L = k.len, hum = r.pick([100, 120]), t0 = r.range(0.06, 0.1);
    o.put(ring([[640, 1, 0.05], [1490, 0.7, 0.04], [2900, 0.5, 0.03], [4600, 0.3, 0.02]], r), 0, 0.22, { wet: 0.6 }); o.snap(puff(r, 1500, 7000, 0.004), 0, 0.2, { wet: 0.5 });
    thump(o, t0, f, { hold: 0.05, fade: 0.17 * L, drive: 2.2, knock: 0.8 });
    o.put(o.rec('brake', { rate: r.range(0.42, 0.6), hp: 170 }), t0, 0.4, { wet: 1 }); o.put(o.rec('giant', { rate: r.range(1, 1.3), hp: 130 }), t0, 0.5, { wet: 0.9 }); o.snap(puff(r, 700, 5500, 0.012), t0, 0.5, { wet: 0.8 });
    const T = 0.9 * L; o.put(make(T, (t) => [1, 2, 3, 5, 7].reduce((a, n) => a + Math.sin(TAU * hum * n * (t - 0.12 * t * t)) / n, 0) * Math.exp(-t / (0.3 * L)) * Math.min(1, t / 0.01)), t0, 0.1, { wet: 0.6, as: 'hum' });
    o.room(2.4 * L, { dark: 0.6, hi: 4200, g: 0.75 }); o.lead = t0;
  });
  add('suck', 'Suck back', 'Everything is pulled into one point', 'reverse impact inhale vacuum rewind', [0.4, 1.4, 5], ALL.replace('punch ', ''), Object.assign({}, DRUMS, { push: 1.5 }), (o, k, r) => {
    const T = k.sec, f = k.low(42, 54), cut = on(-1, T, 0.005), id = r.pick(['gran', 'gong', 'cym']), long = { gran: 3.2, gong: 7, cym: 5.5 }[id], rate = Math.min(id === 'gran' ? 0.8 : 0.9, long / T);
    o.put(by(o.rec(id, { rate, from: Math.min(long, T * rate), sec: T, back: true, hp: 120 }), (t) => Math.pow(t / T, 0.5) * cut(t)), 0, 0.7, { wet: 0.2 });
    o.put(by(filter(pair(() => pink(T, r)), 'bp', (t) => 300 * Math.pow(18, Math.pow(t / T, 1.6)), 0.7), (t) => Math.pow(t / T, 3) * cut(t)), 0, 0.9, { wet: 0.2 });
    o.bass(tone(T, f, (t) => Math.pow(t / T, 3) * cut(t), (t) => k.hot(1.2 + 2 * (t / T))), 0, 0.8);
    o.room(0.7, { dark: 0.4, g: 0.2 }); o.lead = T;
  });

  // ================================================================== trailer hits
  group('hit', 'Trailer hits');
  const brass = (o, k, r, { T, f, bright, rise, hold, fade, hot, sag = 0 }) => {
    const e = (t) => Math.min(1, t / rise) * dies(hold, fade)(t), hz = (m) => (t) => f * m * (1 - 0.035 * Math.exp(-t / 0.06)) * Math.pow(2, (-sag * smooth((t - hold) / (T * 0.5))) / 12);
    const x = pair((c) => filter(push(sum([saws(T, hz(2), [-17, -8, 0, 7, c ? 16 : -14], r), 1], [saws(T, hz(4), [c ? -9 : 8], r), 0.45], [saws(T, hz(6), [c ? 4 : -5], r), 0.2]), hot), 'lp', (t) => 200 + bright * Math.min(1, t / (rise * 2.5)) * Math.exp(-t / (hold + fade * 0.7)), 0.9));
    o.put(by(steep(x, 'hp', 118), e), 0, 0.62, { wet: 0.7 });
    o.bass(tone(T, hz(1), e, k.hot(1.9)), 0, 0.9);
  };
  add('braam', 'Braam', 'The horn of every film trailer', 'inception horn brass epic bwaa', [1.2, 3, 7], ALL, ORCH, (o, k, r) => {
    const f = k.low(41, 55), L = k.len, T = 4 * L;
    brass(o, k, r, { T, f, bright: r.range(2000, 3400), rise: 0.045, hold: 0.55 * L, fade: 0.55 * L, hot: 3 });
    o.put(by(o.rec('low', { note: midi(f * 2), hp: 110, sec: 3.4 * L, long: 3.5 * L }), (t) => dies(0.6 * L, 0.5 * L)(t)), 0, 1.2, { wet: 0.8 });
    if (k.punch) { o.snap(o.rec('gran', { rate: 0.75, hp: 100 }), 0, 0.5, { wet: 0.8 }); thump(o, 0, f, { hold: 0, fade: 0.05, g: 0.3, knock: 0.9 }); }
    o.room(3.4 * L, { dark: 0.7, hi: 4500, g: 0.6 });
  });
  add('darkbraam', 'Dark braam', 'Lower, dirtier, angrier', 'horn growl evil monster trailer distorted', [1.5, 4, 9], ALL, ORCH, (o, k, r) => {
    const f = k.low(36, 47), L = k.len, T = 5 * L, shake = r.range(21, 31);
    brass(o, k, r, { T, f, bright: r.range(900, 1700), rise: 0.11, hold: 0.9 * L, fade: 0.7 * L, hot: 6, sag: r.range(0.5, 2) });
    const g = steep(push(pair((c) => filter(saws(T, f * 2, [c ? 11 : -10, c ? -22 : 24], r), 'bp', (t) => 300 + 500 * Math.exp(-t / L), 1.4)), 5), 'hp', 120), w = wander(r, shake, T); o.put(by(g, (t) => Math.min(1, t / 0.15) * dies(0.8 * L, 0.6 * L)(t) * (0.55 + 0.45 * w(t))), 0, 0.36, { wet: 0.6 });
    o.put(by(o.rec('gong', { rate: 0.45, hp: 130, sec: 5.5 * L }), dies(0.8 * L, 0.9 * L)), 0, 0.35, { wet: 0.5 });
    if (k.punch) { o.snap(o.rec('gran', { rate: 0.6, hp: 95 }), 0, 0.6, { wet: 0.8 }); thump(o, 0, f, { hold: 0, fade: 0.06, g: 0.3, knock: 0.8 }); }
    o.room(4.4 * L, { dark: 0.85, hi: 3000, g: 0.65 });
  });
  const minor = (k, r) => (k.minor == null ? r.chance(0.75) || k.tuned : k.minor) ? 3 : 4;
  add('brass', 'Brass stab', 'The whole brass section, once', 'orchestra horns epic hit news', [0.5, 1.5, 4], ALL, ORCH, (o, k, r) => {
    const m = k.note(41), t3 = minor(k, r), f = k.low(41, 58), L = k.len;
    [0, 7, 12, 12 + t3, 19, 24, 24 + r.pick([0, t3, 7])].forEach((s, i) => o.put(o.rec('stac', { note: m + s, hp: i ? 120 : 90 }), r.range(0, 0.012), 0.6, { pan: mix(-0.6, 0.6, i / 6), wet: 0.8 }));
    o.put(o.rec('timp', { note: m, hp: 90 }), 0, 0.5, { wet: 0.7 }); thump(o, 0, f, { hold: 0.05, fade: 0.14 * L, drive: 1.7, knock: 0.4, g: 0.8 });
    if (r.chance(0.6)) o.put(o.rec('crash', { rate: 1, hp: 300 }), 0, 0.22, { wet: 0.4 });
    o.room(2.2 * L, { dark: 0.5, g: 0.5 });
  });
  add('orch', 'Orchestra hit', 'Strings, brass and drums at once', 'epic stab classical hiphop hit film', [0.5, 1.7, 4], ALL, ORCH, (o, k, r) => {
    const m = k.note(38), t3 = minor(k, r), f = k.low(41, 58), L = k.len;
    [5, 12, 19, 24, 24 + t3, 31, 36].forEach((s, i) => { const n = s === 5 ? 7 : s; o.put(o.rec('spic', { note: m + n, hp: i ? 130 : 95 }), r.range(0, 0.01), 0.62, { pan: mix(-0.8, 0.8, i / 6), wet: 0.8 }); });
    [0, 12, 19, 24, 24 + t3].forEach((s, i) => o.put(o.rec('stac', { note: m + s, hp: i ? 120 : 90 }), r.range(0, 0.012), 0.42, { pan: mix(0.5, -0.5, i / 4), wet: 0.8 }));
    o.put(o.rec('gran', { rate: 0.95, hp: 90 }), 0, 0.5, { wet: 0.7 }); o.put(o.rec('timp', { note: m, hp: 90 }), 0, 0.4, { wet: 0.7 }); o.put(o.rec('cym', { rate: 1, hp: 300 }), 0, 0.25, { wet: 0.4 });
    thump(o, 0, f, { hold: 0.06, fade: 0.17 * L, drive: 1.8, knock: 0.5, g: 0.9 });
    o.room(2.4 * L, { dark: 0.5, g: 0.55 });
  });
  add('strings', 'String stab', 'Short, sharp and nervous', 'violin staccato psycho horror suspense', [0.4, 1.4, 4], 'bass tone pitch space', Object.assign({}, ORCH, { push: 1 }), (o, k, r) => {
    const m = k.note(74), n = r.pick([1, 1, 2, 3]), gap = r.range(0.13, 0.19), set = r.pick([[0, 1, 6, 7], [0, 6, 11, 13], [0, 1, 2, 12], [0, 3, 6, 9]]), f = k.low(43, 57);
    for (let j = 0; j < n; j++) {
      set.concat([-12, -24, -31]).forEach((s, i) => o.put(o.rec('spic', { note: m + s, hp: 170 }), j * gap + r.range(0, 0.008), (0.7 - 0.1 * j) * (s < -12 ? 0.6 : 1), { pan: mix(-0.8, 0.8, i / 6), wet: 0.8 }));
      thump(o, j * gap, f, { hold: 0.03, fade: 0.09, drive: 1.6, knock: 0.3, g: 0.4 });
    }
    o.room(1.9 * k.len, { dark: 0.35, lo: 260, g: 0.5 });
  });
  add('timpani', 'Timpani hit', 'One big drum in a concert hall', 'drum orchestra kettle news announcement', [0.8, 2.4, 6], ALL, DRUMS, (o, k, r) => {
    const m = k.note(43), two = r.chance(0.45), t0 = two ? r.range(0.09, 0.14) : 0;
    if (two) o.put(o.rec('timp', { note: m, hp: 80 }), 0, 0.4, { wet: 0.7 });
    o.put(o.rec('timp', { note: m, hp: 80 }), t0, 0.9, { wet: 0.8 }); o.put(o.rec('timp', { note: m - 12, hp: 80 }), t0, 0.35, { wet: 0.6 });
    thump(o, t0, mtof(m) / 2 > 38 ? mtof(m) / 2 : mtof(m), { hold: 0.1, fade: 0.28 * k.len, drive: 1.5, from: 1.5, knock: 0.35, g: 0.6 });
    o.floor = 70; o.room(2.6 * k.len, { dark: 0.55, g: 0.55 }); o.lead = t0;
  });
  add('gong', 'Gong', 'Slow, huge and final', 'temple asian ceremony bell end', [2, 6, 10], ALL.replace('punch ', ''), DRUMS, (o, k, r) => {
    const L = k.len, f = k.low(41, 52), x = o.rec('gong', { rate: r.range(0.62, 1.02) * k.tune, hp: 90 });
    o.put(by(x, dies(0.6 * L, 2 * L)), 0, 0.9, { wet: 0.4 }); if (r.chance(0.5)) o.put(by(o.rec('gong', { rate: r.range(0.4, 0.55) * k.tune, hp: 100 }), dies(0.6 * L, 2 * L)), 0, 0.4, { wet: 0.4 });
    o.bass(tone(5 * L, f, (t) => smooth(t / 0.12) * dies(0.3 * L, 0.9 * L)(t), k.hot(1.4)), 0, 0.45);
    o.room(3.4 * L, { dark: 0.5, g: 0.4 });
  });
  add('crash', 'Cymbal crash', 'A splash of metal', 'drum hit accent transition', [0.6, 2.4, 6], 'bass punch tone pitch space', Object.assign({}, DRUMS, { push: 0 }), (o, k, r) => {
    const L = k.len, rate = r.range(0.86, 1.12) * k.tune; ['cym', 'crash'].forEach((id, i) => { if (i && r.chance(0.4)) return; o.put(by(o.rec(id, { rate: rate * (i ? 1.04 : 1), hp: 220 }), dies(0.3 * L, 0.9 * L)), 0, i ? 0.55 : 0.8, { wet: 0.35, pan: i ? 0.25 : -0.15 }); });
    thump(o, 0, k.low(47, 58), { hold: 0.03, fade: 0.08, knock: 0.7, g: 0.45 }); o.room(1.8 * L, { dark: 0.2, lo: 400, hi: 12000, g: 0.4 });
  });

  // ================================================================== glitches
  group('glitch', 'Glitch & digital');
  const DIGI = { lufs: -15, push: 0 };
  add('glitch', 'Glitch', 'The picture breaks up for a moment', 'digital error distort cyber hacker broken', [0.2, 0.8, 3], ALL.replace('punch ', ''), DIGI, (o, k, r) => {
    const T = k.sec, step = r.range(0.02, 0.038), f = k.low(44, 58), base = r.range(180, 420) * k.tune;
    for (let t = 0; t < T - step;) {
      const long = Math.min(T - t, r.pick([1, 1, 2, 2, 3, 4]) * step), what = r.float(), pan = r.range(-0.8, 0.8), g = r.range(0.4, 1), env = on(0, long, 0.0015); let x = null;
      if (what < 0.14) x = null;
      else if (what < 0.4) x = by(crush(white(long, r), r.int(2, 26), r.int(2, 5)), env);
      else if (what < 0.64) x = by(crush(saws(long, base * r.pick([1, 1.5, 2, 3, 4, 6, 8]), [0], r, 0.5), r.int(1, 14), r.int(2, 5)), env);
      else if (what < 0.84) { const n = Math.round((long * SR) / r.int(3, 9)), hz = base * r.pick([2, 3, 5, 7]), h = hiss(r); const bit = Float32Array.from({ length: n }, (_, i) => (0.6 * Math.sign(Math.sin((TAU * hz * i) / SR)) + 0.5 * h()) * Math.exp((-3 * i) / n)); x = make(long, () => 0); for (let i = 0; i < x.length; i++) x[i] = bit[i % n]; }
      else { const a = base * r.range(1, 14), b = base * r.range(1, 14); x = sine(long, (s) => a * Math.pow(b / a, s / long), env); }
      if (x) o.put(filter(x, 'hp', 160), t, 0.5 * g, { pan, wet: 0.12 });
      if (r.chance(0.24)) o.bass(tone(Math.min(0.11, T - t), f, on(0, Math.min(0.11, T - t), 0.004), k.hot(2.4)), t, 0.9);
      t += long;
    }
    o.room(0.7, { dark: 0.2, lo: 400, g: 0.3 });
  });
  add('stutter', 'Stutter', 'One moment, repeated faster and faster', 'repeat freeze digital buffer edit', [0.25, 0.8, 2.5], 'bass tone pitch grit space', Object.assign({}, ORCH, DIGI), (o, k, r) => {
    const T = k.sec, m = k.note(53), t3 = minor(k, r), f = k.low(43, 56), src = pair(() => new Float32Array(Math.round(0.5 * SR)));
    [0, 7, 12, 12 + t3].forEach((s) => { const x = o.rec(r.chance(0.5) ? 'stac' : 'spic', { note: m + s, hp: 160 }); src.forEach((d, c) => { for (let i = 0; i < d.length; i++) d[i] += (x[c][i] || 0) * 0.5; }); });
    const sn = o.rec('snare', { hp: 200 }); src.forEach((d, c) => { for (let i = 0; i < d.length; i++) d[i] += (sn[c][i] || 0) * 0.4; });
    const u = T / 8, plan = [1, 1, 1, 0.5, 0.5, 0.5, 0.5, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 1]; let t = 0;
    plan.forEach((w, i) => { const long = w * u; if (t > T - 0.01) return; const last = i === plan.length - 1, up = 1 + (r.chance(0.5) ? 0.02 : 0) * i; o.put(by(src.map((d) => play(d, up, { sec: last ? 0.45 : long })), last ? (s) => Math.exp(-s / 0.12) : on(-1, long * 0.92, 0.002)), t, 0.8, { pan: last ? 0 : i % 2 ? 0.35 : -0.35, wet: last ? 0.6 : 0.1 }); if (w >= 0.5) thump(o, t, f, { hold: 0.015, fade: Math.min(0.05, long * 0.3), knock: 0.7, g: 0.8 }); t += long; });
    o.room(1.2, { dark: 0.3, lo: 300, g: 0.4 });
  });
  add('static', 'Static burst', 'Bad signal', 'noise tv radio interference white', [0.1, 0.7, 5], 'tone grit', Object.assign({}, DIGI, { lufs: -18 }), (o, k, r) => {
    const T = k.sec, w = wander(r, 34, T), h = hiss(r), x = pair(() => white(T, r)); filter(x, 'hp', 650); filter(x, 'lp', 9000, 0.8);
    by(x, (t) => (w(t) > -0.35 ? 1 : 0.25) * (0.75 + 0.25 * w(t * 0.5)) * on(0, T, 0.003)(t));
    x.forEach((d) => { let e = 0; for (let i = 0; i < d.length; i++) { if (Math.abs(h()) > 0.99985) e = 1; d[i] = d[i] * 0.5 + e * h(); e *= 0.986; } });
    o.put(crush(x, r.int(1, 3), 7), 0, 0.7);
  });
  add('radio', 'Radio tuning', 'Looking for a station', 'search dial frequency old broadcast', [1, 2.8, 8], 'tone pitch space', Object.assign({}, DIGI, { lufs: -18 }), (o, k, r) => {
    const T = k.sec, w = wander(r, 9, T), n = Math.max(2, Math.round(T / 0.75));
    o.put(by(filter(filter(pair(() => pink(T, r)), 'hp', 500), 'lp', 4200), (t) => (0.6 + 0.4 * w(t)) * on(0, T, 0.02)(t)), 0, 0.5);
    for (let i = 0; i < n; i++) {
      const at = ((i + r.range(0.1, 0.5)) * T) / n, long = Math.min(T - at, r.range(0.3, 0.65)), env = (t) => Math.pow(Math.sin((Math.PI * t) / long), 0.7), speed = r.range(2500, 7000) * r.pick([-1, 1]), mid = r.range(0.35, 0.65) * long;
      o.put(steep(sine(long, (t) => Math.max(20, Math.abs(t - mid) * Math.abs(speed)), (t) => env(t) * 0.5), 'hp', 280), at, 0.35); // the loudspeaker is small
      if (r.chance(0.5)) { // somebody talking, too short to understand
        const f0 = r.range(95, 190), syl = wander(r, 6, long + 1), v = saws(long, (t) => f0 * (1 + 0.12 * syl(t)), [0], r);
        const talk = sum([filter(v.slice(), 'bp', (t) => 560 + 260 * syl(t * 1.7), 5), 1], [filter(v.slice(), 'bp', (t) => 1500 + 600 * syl(t * 1.3 + 0.4), 7), 0.7], [filter(v, 'bp', 2600, 6), 0.35]);
        o.put(by(steep(push(talk, 2), 'hp', 380), (t) => env(t) * clamp(0.5 + 1.2 * syl(t * 1.1), 0, 1)), at, 0.7, { as: 'voice' });
      } else { const m = k.note(60); o.put(by(filter(filter(sum(...[0, 4, 7, 12].map((s, j) => [saws(long, mtof(m + s), [j * 3 - 4], r), 0.4])), 'hp', 450), 'lp', 2600), (t) => env(t) * (0.6 + 0.4 * Math.cos(TAU * 7 * t))), at, 0.5); }
    }
  });
  add('data', 'Computer thinking', 'Little beeps, very busy', 'beep calculate processing hacker scifi terminal', [0.4, 1.6, 8], 'tone pitch space', Object.assign({}, DIGI, { lufs: -20 }), (o, k, r) => {
    const T = k.sec, step = r.range(0.048, 0.078), base = k.note(r.pick([84, 88, 91])), set = [0, 2, 4, 7, 9, 12, 14, 16], round = r.chance(0.6);
    for (let t = 0; t < T - 0.03; t += step) if (r.chance(0.72)) { const f = mtof(base + r.pick(set)), long = step * r.range(0.45, 0.9); o.put(round ? sine(long, f, on(0, long, 0.003), [2, 0.4]) : by(filter(saws(long, f, [0], r, 0.5), 'lp', 5200), on(0, long, 0.002)), t, r.range(0.25, 0.6), { pan: r.range(-0.5, 0.5), wet: 0.3 }); }
    o.room(0.8, { dark: 0.2, lo: 500, g: 0.35 });
  });
  add('holo', 'Hologram', 'Something flickers into view', 'scifi interface screen appear futuristic', [0.4, 1.3, 5], ALL.replace('punch ', ''), DIGI, (o, k, r) => {
    const T = k.sec, f = r.range(1100, 1900) * k.tune, w = wander(r, 26, T + 1), hz = r.range(31, 52), env = (t) => smooth(t / 0.09) * Math.pow(1 - t / T, 0.6);
    o.put(by(pair(() => sum(...[1, 1.334, 2.01, 2.68, 4.03].map((m) => [sine(T, (t) => f * m * (1 + 0.55 * Math.exp(-t / 0.05)), () => 1, [0.5, 0.9]), 0.4 / m]))), (t) => env(t) * (0.55 + 0.45 * Math.sin(TAU * hz * t)) * (w(t) > -0.62 ? 1 : 0.15)), 0, 0.5, { wet: 0.5 });
    o.put(by(filter(pair(() => white(T, r)), 'bp', 5200, 1.2), (t) => env(t) * clamp(w(t + 0.4), 0, 1)), 0, 0.25, { wet: 0.4 });
    o.bass(tone(T, 55 * k.tune, (t) => env(t) * smooth(t / 0.05), k.hot(1.8)), 0, 0.28);
    o.room(1.3, { dark: 0.2, lo: 400, g: 0.5 });
  });
  add('signal', 'Signal lost', 'A steady tone, then nothing', 'tv beep cut off interrupt censor', [0.5, 1.5, 5], 'tone pitch', Object.assign({}, DIGI, { lufs: -19 }), (o, k, r) => {
    const T = k.sec, w = wander(r, 22, T + 1), bad = (t) => smooth((t - T * 0.25) / (T * 0.6)), hz = 1000 * k.tune;
    const g = (t) => (w(t) + 1 > bad(t) * 1.7 ? 1 : 0); let s = 0; const soft = make(T, (t) => { s += 0.02 * (g(t) - s); return s; }), a = (t) => soft[Math.min(soft.length - 1, Math.round(t * SR))];
    o.put(sine(T, (t) => hz * (1 + 0.03 * bad(t) * w(t * 0.7)), (t) => a(t) * on(0, T, 0.003)(t)), 0, 0.5); o.put(by(crush(filter(pair(() => white(T, r)), 'bp', 2600, 0.4), 3, 6), (t) => (1 - a(t)) * bad(t) * on(0, T, 0.003)(t)), 0, 0.8);
    o.put(sine(0.09, (t) => 5200 * Math.exp(-t / 0.03) + 60, (t) => Math.exp(-t / 0.03)), T, 0.3);
  });
  add('zap', 'Electric zap', 'Sparks from a broken cable', 'electricity shock spark lightning taser', [0.2, 0.9, 5], ALL, Object.assign({}, DIGI, { lufs: -15 }), (o, k, r) => {
    const T = k.sec, w = wander(r, 11, T + 1), h = hiss(r), hz = r.range(95, 130), x = pair(() => new Float32Array(Math.round(T * SR)));
    for (let t = 0; t < T - 0.01; t += (1 / hz) * r.range(0.6, 1.5)) { const g = clamp(0.35 + 0.8 * w(t), 0, 1) * Math.pow(1 - t / T, 0.4) * r.range(0.4, 1); if (g < 0.08) continue; const n = Math.round(r.range(0.0008, 0.0035) * SR), a = Math.round(t * SR), p = r.range(0.3, 0.7); for (let i = 0; i < n * 4 && a + i < x[0].length; i++) { const v = h() * Math.exp(-i / n) * g; x[0][a + i] += v * (1 - p); x[1][a + i] += v * p; } }
    o.put(filter(x, 'hp', 900 * k.tune), 0, 1.4, { wet: 0.35 });
    o.put(by(filter(push(pair((c) => saws(T, hz * (c ? 1.004 : 1), [0], r)), 2), 'bp', 1900 * k.tune, 0.6), (t) => clamp(0.2 + w(t), 0, 1) * (1 - t / T)), 0, 0.3, { wet: 0.3 });
    o.snap(puff(r, 1800, 13000, 0.012), 0, 0.8, { wet: 0.5 }); thump(o, 0, k.low(50, 62), { hold: 0.03, fade: 0.07, knock: 0.7, g: 0.55 });
    o.room(0.9, { dark: 0.2, lo: 500, hi: 12000, g: 0.4 });
  });

  // ================================================================== pops and clicks
  group('ui', 'UI: pops & clicks');
  const TINY = { lufs: -22, push: -3 };
  add('pop', 'Pop', 'For things that appear', 'bubble text button appear cute', [0.05, 0.12, 0.4], 'bass tone pitch space', TINY, (o, k, r) => {
    const f = r.range(300, 620) * k.tune, up = r.range(0.9, 2), fade = r.range(0.013, 0.024) * k.len; let p = 0;
    o.put(make(fade * 8, (t) => { p += (f * (1 + up * Math.min(1, t / 0.028))) / SR; return Math.sin(TAU * p) * Math.min(1, t / 0.0007) * Math.exp(-t / fade); }), 0, 1, { wet: 0.2, as: 'tone' });
    o.put(puff(r, 1500, 7000, 0.0015), 0, 0.12); o.bass(sub({ f: 85 * k.tune, from: 160, drop: 0.01, hold: 0.004, fade: 0.018, drive: 1.3 }), 0, 0.3); o.floor = 200; o.room(0.35, { dark: 0.3, lo: 500, g: 0.25 });
  });
  add('bubble', 'Bubbles', 'A few drops of fun', 'water cute kids blub underwater', [0.15, 0.5, 2], 'tone pitch space', TINY, (o, k, r) => {
    const n = Math.max(2, Math.round(k.sec * 9)); for (let i = 0; i < n; i++) o.put(bubble(r.range(420, 1500) * k.tune, r.range(0.012, 0.03), r.range(0.3, 0.9)), (k.sec * (i + 0.6 * r.float())) / n, r.range(0.4, 1), { pan: r.range(-0.4, 0.4), wet: 0.3 }); o.room(0.5, { dark: 0.3, lo: 400, g: 0.3 });
  });
  const press = (o, r, at, f, g, pan = 0) => o.put(sum([ring([[f, 1, 0.014], [f * 1.9, 0.7, 0.01], [f * 2.9, 0.45, 0.008]], r), 0.5], [ring([[f * 0.17, 1, 0.026]], r), 0.3], [puff(r, 2200, 9500, 0.0012)[0], 0.4]), at, g, { pan, wet: 0.15 });
  add('click', 'Click', 'A mouse button, down and up', 'mouse button tap press select computer', [0.06, 0.14, 0.4], 'tone pitch space', TINY, (o, k, r) => { const f = r.range(1900, 2900) * k.tune, gap = r.range(0.07, 0.1) * k.len; press(o, r, 0, f, 1); press(o, r, gap, f * r.range(1.1, 1.3), 0.5); o.room(0.3, { dark: 0.2, lo: 600, g: 0.25 }); });
  add('switch', 'Switch', 'A solid clack', 'toggle lever button on off light', [0.06, 0.16, 0.5], 'bass tone pitch space', Object.assign({}, TINY, { push: -2 }), (o, k, r) => {
    const f = r.range(620, 980) * k.tune; for (const [t, g] of [[0, 0.55], [r.range(0.014, 0.024) * k.len, 1]]) { o.put(ring([[f, 1, 0.05], [f * 2.61, 0.7, 0.035], [f * 4.7, 0.45, 0.022], [f * 0.38, 0.8, 0.05]], r), t, 0.4 * g, { wet: 0.25 }); o.put(puff(r, 1400, 8500, 0.002), t, 0.4 * g, { wet: 0.2 }); o.bass(sub({ f: 72 * k.tune, from: 170, drop: 0.008, hold: 0.006, fade: 0.02, drive: 1.5 }), t, 0.4 * g); }
    o.floor = 120; o.room(0.4, { dark: 0.4, lo: 300, g: 0.3 });
  });
  const chime = (r, m, long, kind = 'bar') => { const x = ring(body(kind, mtof(m), long, r), r); for (let i = 0; i < 40; i++) x[i] *= i / 40; return x; };
  add('ding', 'Ding', 'Clear and friendly', 'bell chime idea notification correct', [0.4, 1.6, 4], 'tone pitch space', TINY, (o, k, r) => { const m = k.note(r.pick([84, 88, 91])); o.put(pair(() => chime(r, m + r.range(-0.02, 0.02), 1.7 * k.len, r.pick(['bar', 'glass']))), 0, 0.5, { wet: 0.4 }); if (r.chance(0.4)) o.put(chime(r, m + 12, 0.9 * k.len), 0.002, 0.15, { wet: 0.4 }); o.room(1.7, { dark: 0.2, lo: 500, hi: 11000, g: 0.4 }); });
  add('notify', 'Notification', 'Two notes that say hello', 'message alert phone app chime', [0.3, 0.9, 2.5], 'tone pitch space', TINY, (o, k, r) => {
    const m = k.note(76), up = r.pick([[0, 5], [0, 7], [0, 4], [7, 12], [4, 0], [0, 9]]), gap = r.range(0.09, 0.14), kind = r.pick(['marimba', 'bar', 'glass']);
    up.forEach((s, i) => o.put(sum([chime(r, m + s, (i ? 0.95 : 0.5) * k.len, kind), 0.6], [chime(r, m + s, 0.3, 'marimba'), 0.5]), i * gap, i ? 1 : 0.8, { pan: i ? 0.12 : -0.12, wet: 0.35 })); o.room(1.2, { dark: 0.2, lo: 450, g: 0.35 });
  });
  add('sent', 'Message sent', 'Off it goes', 'swoosh send mail text fly', [0.2, 0.45, 1.2], 'tone pitch space', TINY, (o, k, r) => { const T = k.sec, t = k.tune; o.put(rush(r, T, { lo: 500 * t, hi: 5200 * t, at: 0.6, q: 1.2, up: 1.4, down: 1.4, shake: 0.05, pan: [-0.2, 0.7] }), 0, 0.8, { wet: 0.3 }); let p = 0; o.put(make(0.16 * k.len, (x) => { p += (mtof(k.note(72)) * Math.pow(2, x / (0.14 * k.len))) / SR; return Math.sin(TAU * p) * Math.sin((Math.PI * x) / (0.16 * k.len)); }), T * 0.3, 0.45, { wet: 0.4, as: 'tone' }); o.room(0.9, { dark: 0.2, lo: 500, g: 0.35 }); });
  add('success', 'Success', 'Well done!', 'correct win right complete done level', [0.5, 1.4, 3], 'tone pitch space', TINY, (o, k, r) => { const m = k.note(72), run = r.pick([[0, 4, 7, 12], [0, 7, 12], [0, 4, 7, 11, 12], [7, 12, 16]]), gap = r.range(0.07, 0.1); run.forEach((s, i) => o.put(sum([chime(r, m + s, i === run.length - 1 ? 1.5 * k.len : 0.5, r.pick(['bar', 'glass'])), 0.5], [chime(r, m + s, 0.35, 'marimba'), 0.6]), i * gap, 0.75 + 0.25 * (i / run.length), { pan: mix(-0.3, 0.3, i / run.length), wet: 0.4 })); o.room(1.6, { dark: 0.2, lo: 450, g: 0.4 }); });
  add('wrong', 'Wrong answer', 'Nope', 'error fail buzzer quiz no', [0.3, 0.6, 1.5], 'bass tone pitch grit', Object.assign({}, TINY, { lufs: -18 }), (o, k, r) => {
    const f = r.range(118, 152) * k.tune, n = r.pick([1, 2, 2]), long = (k.sec * (n === 1 ? 0.9 : 0.42)), gap = k.sec * 0.52;
    for (let i = 0; i < n; i++) { const g = i ? 0.94 : 1; o.put(by(filter(push(pair((c) => sum([saws(long, f * g, [0], r, 0.5), 0.7], [saws(long, f * g * 1.06, [c ? 4 : -4], r), 0.6])), 2.5), 'lp', 2100), on(0, long, 0.006)), i * gap, 0.7); o.bass(tone(long, (f * g) / 2, on(0, long, 0.008), k.hot(1.8)), i * gap, 0.45); }
  });
  add('beeps', 'Three, two, one, go', 'Short, short, short, long', 'countdown timer race start beep', [2, 4, 8], 'tone pitch space', Object.assign({}, TINY, { lufs: -20 }), (o, k, r) => { const gap = (k.sec - 0.7) / 3, m = k.note(81), soft = r.chance(0.5); for (let i = 0; i < 4; i++) { const long = i < 3 ? 0.13 : 0.65, f = mtof(m + (i < 3 ? 0 : 12)); o.put(soft ? sine(long, f, on(0, long, 0.005), [2, 0.25]) : by(filter(saws(long, f, [0], r, 0.5), 'lp', 4200), on(0, long, 0.004)), i * gap, 0.6, { wet: 0.25 }); } o.room(0.8, { dark: 0.2, lo: 500, g: 0.25 }); o.lead = gap * 3; });

  // ================================================================== everyday
  group('life', 'Everyday');
  const REAL = { lufs: -18, push: 0 };
  add('shutter', 'Camera shutter', 'A photo is taken', 'photo click snapshot freeze picture', [0.15, 0.35, 1], 'tone pitch space', REAL, (o, k, r) => {
    const t = k.tune, L = k.len, clack = (at, g, f) => { o.put(ring([[f, 1, 0.035], [f * 1.63, 0.8, 0.03], [f * 2.72, 0.6, 0.022], [f * 4.05, 0.4, 0.016], [f * 0.29, 0.7, 0.03]], r), at, 0.3 * g, { wet: 0.25 }); o.put(puff(r, 1300, 9500, 0.003), at, 0.6 * g, { wet: 0.2 }); };
    const f = r.range(1250, 1750) * t; clack(0, 0.7, f); clack(r.range(0.018, 0.03) * L, 0.45, f * 1.5); clack(r.range(0.075, 0.13) * L, 1, f * 0.82); o.put(puff(r, 2500, 11000, 0.014, { rise: 0.01 }), 0.04 * L, 0.16);
    if (r.chance(0.35)) o.put(by(filter(saws(0.3 * L, (x) => 260 + 90 * Math.min(1, x / 0.05), [0], r), 'bp', 2100, 1.4), on(0, 0.3 * L, 0.02)), 0.16 * L, 0.12); // the film moves on
    o.room(0.4, { dark: 0.3, lo: 400, g: 0.3 });
  });
  const key = (o, r, at, g, wide = false, pan = 0) => { const f = r.range(250, 420) * (wide ? 0.66 : 1), a = r.range(1500, 2700); o.put(sum([ring([[f, 1, 0.032], [f * 2.3, 0.4, 0.02]], r), 0.5], [ring([[a, 1, 0.016], [a * 1.74, 0.7, 0.012], [a * 2.6, 0.4, 0.008]], r), 0.28], [puff(r, 1700, 8000, 0.0022)[0], 0.4]), at, g, { pan, wet: 0.15 }); o.put(sum([ring([[a * 1.3, 1, 0.01]], r), 0.18], [puff(r, 2500, 9000, 0.0014)[0], 0.3]), at + r.range(0.06, 0.1), g * 0.45, { pan, wet: 0.1 }); };
  add('typing', 'Keyboard typing', 'Someone in a hurry', 'computer laptop keys write office', [0.6, 2.6, 15], 'tone pitch space', Object.assign({}, REAL, { lufs: -22 }), (o, k, r) => { let n = 0; for (let t = 0; t < k.sec - 0.1; n++) { const space = n % 6 === 5; key(o, r, t, r.range(0.55, 1) * (space ? 1.15 : 1), space, r.range(-0.3, 0.3)); t += r.chance(0.07) ? r.range(0.25, 0.4) : r.range(0.075, 0.165); } o.room(0.35, { dark: 0.4, lo: 300, g: 0.3 }); });
  add('typewriter', 'Typewriter', 'Letters hit the paper, then the bell', 'old retro write letters title vintage', [0.8, 2.8, 12], 'tone pitch space', REAL, (o, k, r) => {
    const T = k.sec, end = T > 1.6 ? T - 0.75 : T;
    for (let t = 0; t < end - 0.05; t += r.chance(0.08) ? 0.3 : r.range(0.1, 0.17)) { const f = r.range(820, 1080), g = r.range(0.6, 1); o.put(sum([ring([[f, 1, 0.045], [f * 2.31, 0.8, 0.035], [f * 3.7, 0.6, 0.026], [f * 5.6, 0.4, 0.018], [190, 1.1, 0.04]], r), 0.3], [puff(r, 1300, 9000, 0.0025)[0], 0.6]), t, g, { pan: mix(-0.25, 0.25, t / end), wet: 0.2 }); o.put(puff(r, 2500, 8000, 0.0012), t + 0.05, 0.16 * g); }
    if (end < T) { o.put(chime(r, 98.5, 1.2, 'bell'), end, 0.25, { pan: 0.3, wet: 0.4 }); for (let i = 0; i < 15; i++) o.put(ring([[1700, 1, 0.012], [3300, 0.8, 0.009]], r), end + 0.2 + i * 0.021, 0.16, { pan: mix(0.3, -0.3, i / 15) }); o.put(sum([ring([[230, 1, 0.07], [610, 0.7, 0.05], [1500, 0.5, 0.03]], r), 0.4], [puff(r, 700, 6000, 0.005)[0], 0.6]), end + 0.53, 0.9, { pan: -0.3, wet: 0.3 }); }
    o.room(0.5, { dark: 0.4, lo: 300, g: 0.3 });
  });
  add('cash', 'Cash register', 'Money in the bank', 'money sale kaching profit shop coins', [0.7, 1.5, 3], 'tone pitch space', REAL, (o, k, r) => {
    const t = k.tune; o.put(sum([ring([[410, 1, 0.07], [930, 0.8, 0.05], [1720, 0.6, 0.04], [3100, 0.4, 0.025]], r), 0.35], [puff(r, 900, 7000, 0.006)[0], 0.6]), 0, 0.8, { wet: 0.2 });
    o.put(rush(r, 0.2, { lo: 700, hi: 3200, at: 0.7, q: 0.8, shake: 0.5, hz: 60, pan: [0, 0.2] }), 0.02, 0.4);
    for (const [at, g] of [[0.11, 0.8], [0.19, 1]]) for (const f of [2350, 2790]) o.put(ring(body('bell', (f * t) / 2, 1.5 * k.len, r, 0.004), r), at, 0.17 * g, { pan: f > 2500 ? 0.2 : -0.1, wet: 0.35 });
    o.put(sum([ring([[150, 1, 0.09], [320, 0.7, 0.07], [800, 0.4, 0.04]], r), 0.5], [puff(r, 500, 4500, 0.008)[0], 0.5]), 0.3, 0.7, { wet: 0.3, as: 'tick' });
    for (let i = 0; i < 12; i++) o.put(ring(body('disc', r.range(3600, 6200) * t, r.range(0.04, 0.12), r, 0.03), r), 0.3 + Math.pow(r.float(), 1.5) * 0.35, 0.1 * r.float(), { pan: r.range(-0.4, 0.4), wet: 0.3 });
    o.room(0.7, { dark: 0.3, lo: 400, g: 0.3 });
  });
  add('coins', 'Coins', 'They bounce, roll and settle', 'money drop change treasure metal', [0.5, 1.4, 4], 'tone pitch space', REAL, (o, k, r) => {
    const n = r.pick([1, 2, 3, 5]); for (let c = 0; c < n; c++) { const f = r.range(2900, 5200) * k.tune, pan = r.range(-0.5, 0.5), e = r.range(0.7, 0.8), long = r.range(0.1, 0.22); let t = c * r.range(0.05, 0.17), gap = r.range(0.2, 0.32) * k.len, g = 1; for (let i = 0; i < 40 && gap > 0.006 && t < k.sec * 1.3; i++) { o.put(ring(body('disc', f, long * (0.45 + 0.55 * g), r, 0.006), r), t, 0.3 * g, { pan, wet: 0.3 }); t += gap; gap *= e; g = Math.max(0.16, g * 0.86); } }
    o.room(0.7, { dark: 0.2, lo: 600, g: 0.3 });
  });
  add('clock', 'Ticking clock', 'Time is running out. Loops', 'time tick tock countdown suspense wait', [2, 4, 20], 'bass tone pitch space', Object.assign({}, REAL, { loop: true, lufs: -26, push: -3 }), (o, k, r) => {
    const n = 2 * Math.max(1, Math.round(k.sec / r.pick([1, 1, 2]))), gap = k.sec / n, f = r.range(1500, 2500) * k.tune, wood = r.range(260, 420) * k.tune, low = k.low(58, 72), m = batch(2, (i) => sum([ring([[f * (i ? 0.84 : 1), 1, 0.026], [f * (i ? 1.42 : 1.66), 0.8, 0.02], [f * (i ? 2.3 : 2.55), 0.5, 0.013]], r), 0.5], [ring([[wood * (i ? 0.88 : 1), 1, 0.05], [wood * 1.71, 0.5, 0.035]], r), 0.35], [puff(r, 2500, 9000, 0.001)[0], 0.3]));
    for (let i = 0; i < n; i++) { o.put(m[i % 2], i * gap, i % 2 ? 0.8 : 1, { pan: i % 2 ? 0.1 : -0.1, held: true, wet: 0.4, as: 'tick' }); o.bass(sub({ f: low, from: low * 1.6, drop: 0.008, hold: 0.008, fade: 0.026, drive: 1.5 }), i * gap, i % 2 ? 0.2 : 0.3); }
    o.room(1, { dark: 0.5, lo: 300, g: 0.35 });
  });
  add('alarm', 'Alarm clock', 'Time to get up', 'wake morning beep bell ring', [0.6, 2, 8], 'tone pitch space', Object.assign({}, REAL, { lufs: -19 }), (o, k, r) => {
    const T = k.sec, t = k.tune;
    if (r.chance(0.5)) { const f = r.range(1850, 2250) * t; for (let a = 0; a < T - 0.05; a += 0.62) for (let i = 0; i < 4 && a + i * 0.105 < T; i++) o.put(by(filter(saws(0.055, f, [0], r, 0.5), 'lp', 6500), on(0, 0.055, 0.002)), a + i * 0.105, 0.5, { wet: 0.2 }); } else { const f = r.range(1250, 1650) * t, hz = r.range(19, 25), b = [ring(body('bell', f, 0.4, r, 0.01), r), ring(body('bell', f * 1.19, 0.4, r, 0.01), r)]; for (let i = 0; i / hz < T; i++) { o.put(b[i % 2], i / hz, 0.18, { pan: i % 2 ? 0.25 : -0.25, wet: 0.2 }); o.put(puff(r, 2500, 9000, 0.001), i / hz, 0.1); } }
    o.room(0.6, { dark: 0.3, lo: 500, g: 0.25 });
  });
  add('phone', 'Old telephone', 'Ring, ring', 'phone call ringing retro bell office', [1, 2.4, 9], 'tone pitch space', Object.assign({}, REAL, { lufs: -18 }), (o, k, r) => { const f = r.range(1050, 1300) * k.tune, hz = r.range(19, 22), b = [ring(body('bell', f, 0.55, r, 0.006), r), ring(body('bell', f * 1.26, 0.55, r, 0.006), r)]; for (let a = 0; a < k.sec - 0.6; a += 3) for (const s of [0, 0.62]) for (let i = 0; i < 0.42 * hz; i++) { o.put(b[i % 2], a + s + i / hz, 0.16, { pan: i % 2 ? 0.2 : -0.2, wet: 0.3 }); o.put(puff(r, 1500, 7000, 0.001), a + s + i / hz, 0.08); } o.room(0.8, { dark: 0.3, lo: 400, g: 0.3 }); });
  add('buzz', 'Phone buzzing', 'It vibrates on the table', 'vibrate mobile call silent notification', [0.4, 1.6, 6], 'bass tone pitch', Object.assign({}, REAL, { lufs: -20 }), (o, k, r) => {
    const f = r.range(158, 186) * k.tune, w = wander(r, 40, k.sec + 1), long = r.range(0.38, 0.52), gap = long + r.range(0.18, 0.28);
    for (let a = 0; a < k.sec - 0.2; a += gap) { const n = Math.min(long, k.sec - a), x = push(sum([saws(n, (t) => f * Math.min(1, 0.6 + t / 0.09), [0], r, 0.3), 1], [saws(n, (t) => f * 0.5 * Math.min(1, 0.6 + t / 0.09), [0], r, 0.2), 0.35]), 3), y = sum([filter(x.slice(), 'bp', f * 1.02, 1.5), 0.8], [filter(x.slice(), 'bp', 920, 2), 0.35], [filter(x, 'bp', 2300, 1.2), 0.2]); o.put(by(y, (t) => on(0, n, 0.035)(t) * (0.8 + 0.2 * w(a + t))), a, 0.7); o.bass(tone(n, f / 2, on(0, n, 0.04), 1.8), a, 0.2); }
  });
  add('doorbell', 'Doorbell', 'Ding-dong', 'home house visitor chime', [0.8, 2.2, 5], 'tone pitch space', REAL, (o, k, r) => { const m = k.note(r.pick([72, 76])), down = r.pick([4, 4, 3, 5]), gap = r.range(0.45, 0.6); [down, 0].forEach((s, i) => { o.put(ring(body('bar', mtof(m + s), 2 * k.len, r, 0.002), r), i * gap, 0.45, { pan: i ? 0.1 : -0.1, wet: 0.35 }); o.put(puff(r, 900, 5000, 0.003), i * gap, 0.12, { wet: 0.2 }); }); o.room(0.9, { dark: 0.4, lo: 300, g: 0.35 }); });
  add('knock', 'Door knock', 'Someone is at the door', 'wood visitor tap house suspense', [0.4, 0.9, 3], ALL.replace('grit ', ''), REAL, (o, k, r) => {
    const f = r.range(135, 190) * k.tune, n = Math.max(2, Math.round(k.sec / 0.28)), gap = k.sec / n;
    for (let i = 0; i < n; i++) { const t = i * gap + r.range(-0.008, 0.008) * (i ? 1 : 0), g = r.range(0.8, 1); o.put(ring([[f, 1, 0.13], [f * 1.83, 0.8, 0.1], [f * 2.9, 0.6, 0.08], [f * 4.6, 0.45, 0.05], [f * 7.3, 0.3, 0.03]].map(([a, b, c]) => [a * r.range(0.985, 1.015), b, c]), r), t, 0.4 * g, { wet: 0.4, as: 'wood' }); o.snap(puff(r, 600, 4500, 0.0035), t, 0.4 * g, { wet: 0.3 }); o.bass(sub({ f: f * 0.5, from: f * 0.8, drop: 0.01, hold: 0.012, fade: 0.035, drive: 1.5 }), t, 0.5 * g); }
    o.floor = 110; o.room(0.7, { dark: 0.5, lo: 250, g: 0.4 });
  });
  add('doorslam', 'Door slam', 'And they’re gone', 'wood shut angry house close', [0.4, 1, 3], ALL, DRUMS, (o, k, r) => {
    const f = k.low(52, 66), L = k.len, w = r.range(110, 160) * k.tune; o.put(sum([ring([[1300, 1, 0.03], [2700, 0.6, 0.02]], r), 0.3], [puff(r, 1500, 7000, 0.002)[0], 0.4]), 0, 0.3, { wet: 0.4 });
    o.at = 0.045; o.lead = 0.045; thump(o, 0, f, { hold: 0.03, fade: 0.09 * L, drive: 2, knock: 0.9 }); o.put(ring([[w, 1, 0.2], [w * 1.7, 0.8, 0.16], [w * 2.6, 0.7, 0.12], [w * 4.1, 0.5, 0.08], [w * 6.6, 0.35, 0.05]], r), 0, 0.4, { wet: 0.8, as: 'wood' }); o.put(o.rec('giant', { rate: 1.2, hp: 130 }), 0, 0.5, { wet: 0.8 }); o.snap(puff(r, 400, 5500, 0.009), 0, 0.7, { wet: 0.7 });
    for (let i = 0; i < 6; i++) o.put(ring([[r.range(700, 1900), 1, 0.03], [r.range(2200, 4000), 0.6, 0.02]], r), 0.05 + 0.035 * i + r.range(0, 0.02), 0.12 * Math.pow(0.7, i), { wet: 0.5 }); // the frame rattles
    o.room(1 * L, { dark: 0.5, g: 0.5 });
  });
  add('heart', 'Heartbeat', 'Close, deep and slow. Loops', 'pulse fear love suspense medical life', [1.6, 3.6, 15], 'bass punch tone pitch space', Object.assign({}, DRUMS, { loop: true, push: 0 }), (o, k, r) => {
    const n = Math.max(1, Math.round(k.sec / r.range(0.82, 1.05))), gap = k.sec / n, f = k.low(46, 57), second = Math.min(0.31, gap * 0.34), skin = r.int(0, 3);
    for (let i = 0; i < n; i++) for (const [d, g, m, fade] of [[0, 1, 1, 0.055], [second, 0.68, 1.16, 0.042]]) {
      thump(o, i * gap + d, f * m, { hold: 0.028, fade, drive: 1.7, from: 1.9, drop: 0.02, knock: 0.32, short: 0.03, g });
      const x = o.rec('giant', { take: skin, rate: 0.6 * m, hp: 85, lp: 420, sec: 0.35 }); o.put(x, i * gap + d, 0.5 * g, { held: true, wet: 1 });
    }
    o.floor = null; o.room(1.2, { dark: 0.9, lo: 140, hi: 900, g: 0.4 });
  });
  add('glass', 'Glass breaking', 'A window, in a thousand pieces', 'shatter window crash smash bottle', [0.6, 1.5, 4], 'bass punch tone pitch space', Object.assign({}, REAL, { lufs: -15, push: 1 }), (o, k, r) => {
    const t = k.tune, L = k.len; o.snap(puff(r, 2200, 14000, 0.013), 0, 0.8, { wet: 0.3 }); o.put(ring([[r.range(380, 520) * t, 1, 0.06], [1100 * t, 0.7, 0.05]], r), 0, 0.3, { as: 'glass' }); thump(o, 0, 74, { hold: 0.01, fade: 0.035, g: 0.35, knock: 0.5 });
    for (let i = 0; i < 64; i++) { const early = i < 26, at = early ? Math.pow(r.float(), 1.5) * 0.09 : 0.06 + Math.pow(r.float(), 1.7) * 1.25 * L, f = 1700 * Math.pow(5, r.float()) * t; o.put(ring(body('glass', f, r.range(0.04, early ? 0.4 : 0.22), r, 0.03), r), at, (early ? 0.22 : 0.16 * (1 - at / (1.6 * L))) * r.range(0.25, 1), { pan: r.range(-0.8, 0.8), wet: 0.3 }); }
    o.room(0.9, { dark: 0.2, lo: 700, hi: 13000, g: 0.35 });
  });
  add('whistle', 'Referee whistle', 'Stop! Or go!', 'sport football coach start foul', [0.3, 1, 3], 'tone pitch space', Object.assign({}, TRUE, REAL, { lufs: -17 }), (o, k, r) => {
    const T = k.sec, plan = r.pick([[[0, 1, 1]], [[0, 0.3, 0], [0.42, 0.58, 1]], [[0, 0.2, 0], [0.27, 0.2, 0], [0.54, 0.46, 1]]]), rate = r.range(0.92, 1.1) * k.tune;
    for (const [at, long, take] of plan) o.put(by(o.rec('whistle', { take: long > 0.4 || take ? 0 : 1, rate: rate * r.range(0.99, 1.01), sec: long * T, hp: 900 }), on(-1, long * T, 0.03)), at * T, 0.8, { wet: 0.35 });
    o.room(1.5, { dark: 0.3, lo: 800, g: 0.35 });
  });
  add('applause', 'Applause', 'A real audience', 'clap crowd audience cheer show award', [1.5, 5, 20], 'tone space', Object.assign({}, TRUE, REAL, { lufs: -18 }), (o, k, r) => {
    const T = k.sec, env = (t) => smooth(t / Math.min(0.8, T * 0.2)) * (1 - smooth((t - T * 0.66) / (T * 0.34))), long = [6.1, 13.8];
    for (let row = 0; row < 3; row++) { // three rows of the same hall, each from another moment; longer than the recording: pieces that blend
      const take = row ? 1 : 0, rate = r.range(0.92, 1.1), piece = Math.min(T + 0.1, (long[take] / rate) * 0.8), g = [0.7, 0.6, 0.4][row], pan = [0, -0.7, 0.7][row];
      for (let t = 0; t < T; t += piece * 0.75) { const room = long[take] - piece * rate, x = o.rec('applause', { take, rate, from: r.float() * Math.max(0, room), sec: piece }), a = t; o.put(by(x, (s) => (a ? Math.sqrt(smooth(s / (piece * 0.25))) : 1) * Math.sqrt(1 - smooth((s - piece * 0.75) / (piece * 0.25))) * env(a + s)), t, g, { pan, wet: 0.35 }); }
    }
    o.room(1.6, { dark: 0.5, lo: 300, g: 0.4 });
  });
  add('church', 'Church bell', 'From the tower', 'bell toll wedding funeral village clock hour', [2, 6, 16], 'bass tone pitch space', Object.assign({}, TRUE, REAL, { lufs: -17 }), (o, k, r) => {
    const n = Math.max(1, Math.round(k.sec / r.range(2, 2.8))), rate = r.range(0.42, 0.62) * k.tune; for (let i = 0; i < n; i++) o.put(o.rec('church', { rate: rate * (r.chance(0.3) ? 1.122 : 1), hp: 70, sec: 8 }), (i * k.sec) / n + r.range(0, 0.05), r.range(0.8, 1), { wet: 0.5 }); o.room(4, { dark: 0.6, g: 0.5 });
  });
  add('shopbell', 'Shop bell', 'Somebody comes in', 'door store customer bell enter small', [0.6, 1.4, 3], 'tone pitch space', Object.assign({}, TRUE, REAL, { lufs: -20 }), (o, k, r) => { const n = r.int(2, 5), rate = r.range(1.5, 2.1) * k.tune; for (let i = 0, t = 0; i < n; i++, t += r.range(0.08, 0.2) * k.len) o.put(o.rec('handbell', { rate: rate * r.range(0.985, 1.015), hp: 300 }), t, Math.pow(0.8, i), { pan: r.range(-0.3, 0.3), wet: 0.3 }); o.room(0.8, { dark: 0.4, lo: 400, g: 0.3 }); });
  add('train', 'Train whistle', 'All aboard', 'steam railway station old locomotive', [1, 2.4, 6], 'tone pitch space', Object.assign({}, TRUE, REAL), (o, k, r) => { const n = r.pick([1, 2, 2]), rate = r.range(0.72, 0.95) * k.tune, long = Math.min(k.sec / n, 2.4 / rate); for (let i = 0; i < n; i++) o.put(by(o.rec('train', { rate, sec: long, hp: 280 }), on(-1, long, 0.08)), (i * k.sec) / n, 0.8, { wet: 0.7 }); o.room(3.2, { dark: 0.6, lo: 300, g: 0.6 }); });

  // ================================================================== funny
  group('fun', 'Funny');
  const FUN = { lufs: -17, push: 0 };
  add('boing', 'Boing', 'A spring lets go', 'cartoon spring jump bounce comedy', [0.4, 1, 2.5], 'bass tone pitch space', FUN, (o, k, r) => {
    const T = k.sec, f = r.range(92, 150) * k.tune, hz = r.range(7, 11), deep = r.range(0.25, 0.5), wob = (t) => Math.sin(TAU * (hz * t + 6 * t * t)) * Math.exp(-t / (0.32 * k.len)), path = (t) => f * (1 + deep * wob(t) + 0.3 * Math.exp(-t / 0.04));
    const x = saws(T, path, [0], r, 0.2); o.put(by(sum([filter(x.slice(), 'bp', (t) => 700 + 520 * wob(t) + 300 * Math.exp(-t / 0.2), 3.2), 1], [filter(x.slice(), 'bp', (t) => 1900 + 900 * wob(t), 4), 0.6], [filter(x, 'lp', 420), 0.4]), (t) => Math.min(1, t / 0.002) * Math.exp(-t / (0.3 * k.len))), 0, 0.9, { wet: 0.2 }); o.floor = 60; o.bass(tone(T, (t) => path(t) * 0.5, (t) => Math.min(1, t / 0.004) * Math.exp(-t / (0.2 * k.len)), 1.4), 0, 0.3); o.room(0.6, { dark: 0.4, lo: 250, g: 0.3 });
  });
  const slide = (id, name, say, words, a, b) => add(id, name, say, words, [0.25, 0.7, 2.5], 'tone pitch space', FUN, (o, k, r) => {
    const T = k.sec, x0 = a * r.range(0.85, 1.15) * k.tune, x1 = b * r.range(0.85, 1.2) * k.tune, hz = (t) => x0 * Math.pow(x1 / x0, smooth(t / (T * 0.9))) * (1 + 0.022 * smooth((t - T * 0.6) / (T * 0.3)) * Math.sin(TAU * 6.4 * t)), env = (t) => Math.min(1, t / 0.03) * on(-1, T, 0.06)(t);
    o.put(sum([sine(T, hz, env), 0.8], [sine(T, (t) => hz(t) * 2, env), 0.1], [sine(T, (t) => hz(t) * 3, env), 0.05], [by(filter(white(T, r), 'bp', (t) => hz(t) * 1.02, 4), env), 0.35]), 0, 0.7, { wet: 0.25 }); o.room(0.9, { dark: 0.3, lo: 500, g: 0.35 });
  });
  slide('slideup', 'Slide whistle up', 'Up it goes', 'cartoon whistle rise climb comedy', 480, 1850); slide('slidedown', 'Slide whistle down', 'And down it comes', 'cartoon whistle fall fail comedy', 1750, 460);
  add('bombfall', 'Falling bomb', 'Look out below', 'cartoon whistle drop dive fall', [1, 2.4, 6], 'tone pitch space', FUN, (o, k, r) => { const T = k.sec, a = r.range(1900, 2500) * k.tune, hz = (t) => a * Math.pow(r0, Math.pow(t / T, 1.15)) * (1 + 0.006 * Math.sin(TAU * 5.5 * t)), r0 = r.range(0.2, 0.32), env = (t) => smooth(t / 0.25) * (0.55 + 0.45 * (t / T)) * on(-1, T, 0.012)(t); o.put(pair(() => sum([sine(T, hz, env, [1.002, 0.25]), 0.8], [sine(T, (t) => hz(t) * 2, env), 0.08], [by(filter(white(T, r), 'bp', hz, 5), env), 0.3])), 0, 0.7, { wet: 0.4 }); o.room(1.7, { dark: 0.4, lo: 350, g: 0.45 }); o.lead = T; });
  add('rimshot', 'Ba-dum-tss', 'After the joke', 'drum joke comedy punchline snare cymbal', [0.8, 1.6, 3], ALL.replace('grit ', ''), Object.assign({}, DRUMS, { push: 0.5 }), (o, k, r) => {
    const u = r.range(0.15, 0.19), t = k.tune; o.put(o.rec('tomh', { rate: 1.05 * t, hp: 95 }), 0, 0.75, { pan: -0.25, wet: 0.35 }); o.put(o.rec('snare', { rate: t, hp: 150 }), 0, 0.35, { wet: 0.35 }); o.put(o.rec('toml', { rate: t, hp: 90 }), u, 0.85, { pan: 0.25, wet: 0.35 }); thump(o, u, 72 * t, { hold: 0.02, fade: 0.07, knock: 0.3, g: 0.4 });
    const at = u * r.pick([2.4, 3]); o.put(o.rec('crash', { rate: r.range(1, 1.1) * t, hp: 260 }), at, 0.6, { pan: 0.2, wet: 0.3 }); o.put(o.rec('kick', { rate: t, hp: 110 }), at, 0.6, { wet: 0.2 }); thump(o, at, 52 * t, { hold: 0.03, fade: 0.08, knock: 0.8, g: 0.9 }); o.room(0.8, { dark: 0.4, lo: 250, g: 0.35 }); o.lead = at;
  });
  add('sadbone', 'Sad trombone', 'Womp, womp, womp, wooomp', 'fail lose comedy trumpet disappointed', [1.6, 3, 6], 'bass tone pitch space', Object.assign({}, ORCH, FUN), (o, k, r) => {
    const u = k.sec / 6.4, m = k.note(53); [0, -1, -2, -3].forEach((s, i) => { const last = i === 3, long = last ? u * 3.1 : u * 0.9, wah = (t) => (last ? 0.5 + 0.5 * Math.cos(TAU * 5.2 * t) : Math.min(1, t / (long * 0.4)) * (1 - 0.6 * smooth((t - long * 0.5) / (long * 0.5)))); const x = o.rec('low', { note: m + s, sec: long, long: long * 1.1, rate: (t) => Math.pow(2, ((last ? 0.45 * Math.sin(TAU * 5.2 * t) * smooth(t / 0.4) - 1.2 * smooth((t - long * 0.7) / (long * 0.3)) : -0.35 * smooth((t - long * 0.5) / (long * 0.5))) + -0.8 * Math.exp(-t / 0.04)) / 12), hp: 90 }); filter(x, 'lp', (t) => 420 + 1900 * wah(t), 1.6); o.put(by(x, (t) => Math.min(1, t / 0.02) * on(-1, long, 0.05)(t)), i * u * 1.1, 2, { wet: 0.4 }); }); o.room(1, { dark: 0.4, lo: 200, g: 0.35 });
  });
  add('tada', 'Ta-da!', 'Look at that', 'fanfare reveal win magic surprise trumpet', [0.9, 2, 4], ALL.replace('grit ', ''), Object.assign({}, ORCH, { push: 0.5 }), (o, k, r) => {
    const m = k.note(48), u = r.range(0.15, 0.2), long = 1.1 * k.len; [0, 7, 12, 16, 19].forEach((s, i) => o.put(o.rec('stac', { note: m + s, hp: 110 }), r.range(0, 0.008), 0.5, { pan: mix(-0.5, 0.5, i / 4), wet: 0.5 }));
    [0, 4, 7, 12, 16].forEach((s, i) => { o.put(by(o.rec('low', { note: m + s, hp: 110, sec: long + 0.5, long: long + 0.6 }), dies(long * 0.75, 0.16)), u + r.range(0, 0.012), 1, { pan: mix(-0.6, 0.6, i / 4), wet: 0.6 }); o.put(o.rec('stac', { note: m + 12 + s, hp: 160 }), u, 0.5, { pan: mix(0.5, -0.5, i / 4), wet: 0.6 }); });
    o.put(o.rec('cym', { rate: 1, hp: 300 }), u, 0.3, { wet: 0.4 }); o.put(o.rec('timp', { note: k.note(43), hp: 85 }), u, 0.6, { wet: 0.5 }); thump(o, u, k.low(43, 58), { hold: 0.08, fade: 0.16, drive: 1.6, knock: 0.4, g: 0.6 }); o.room(1.7, { dark: 0.4, g: 0.45 }); o.lead = u;
  });
  add('drumroll', 'Drum roll', 'And the winner is…', 'suspense circus announce award snare', [1, 3, 10], ALL.replace('grit ', ''), Object.assign({}, DRUMS, { push: 0.5 }), (o, k, r) => {
    const T = k.sec, hz = r.range(21, 34), start = r.range(0.08, 0.24); for (let i = 0, t = 0; t < T; i++, t += r.range(0.9, 1.1) / hz) { const p = t / T; o.put(o.rec('snr', { take: i, rate: r.range(0.96, 1.05) * k.tune, hp: 170, sec: 0.35 }), t, (start + 0.34 * p * p) * r.range(0.75, 1), { pan: i % 2 ? 0.12 : -0.12, wet: 0.35 }); }
    o.put(o.rec('crash', { rate: 1, hp: 260 }), T, 0.6, { wet: 0.35 }); o.put(o.rec('snare', { hp: 150 }), T, 0.6, { wet: 0.3 }); o.put(o.rec('kick', { hp: 110 }), T, 0.5); thump(o, T, k.low(48, 58), { hold: 0.03, fade: 0.09, knock: 0.8, g: 0.8 }); o.room(1, { dark: 0.4, lo: 260, g: 0.35 }); o.lead = T;
  });
  add('squeak', 'Squeaky toy', 'Press it again', 'toy rubber duck cute dog', [0.15, 0.4, 1], 'tone pitch space', FUN, (o, k, r) => { const n = r.pick([1, 2, 2]), long = k.sec * (n === 1 ? 0.95 : 0.42); for (let i = 0; i < n; i++) { const a = r.range(720, 1050) * k.tune * (i ? 0.86 : 1), hz = (t) => a * (1 + 0.55 * Math.sin(Math.PI * Math.min(1, t / long))) * (1 + 0.012 * Math.sin(TAU * 63 * t)); o.put(by(sum([filter(saws(long, hz, [0], r, 0.35), 'bp', (t) => hz(t) * 2.2, 1.6), 1], [filter(white(long, r), 'bp', 3400, 1), 0.12]), (t) => Math.min(1, t / 0.012) * on(-1, long, 0.03)(t)), i * k.sec * 0.52, 0.8, { wet: 0.15 }); } o.room(0.4, { dark: 0.3, lo: 500, g: 0.25 }); });
  add('airhorn', 'Air horn', 'Bap, bap, baaap!', 'dj party hype loud stadium dancehall', [0.6, 1.5, 4], 'tone pitch space', Object.assign({}, FUN, { lufs: -13, push: 1 }), (o, k, r) => {
    const T = k.sec, f = r.range(430, 500) * k.tune, u = Math.min(0.17, T * 0.13), hits = r.chance(0.7) ? [[0, u * 0.72], [u, u * 0.72], [u * 2, T - u * 2]] : [[0, T]];
    for (const [at, long] of hits) { const hz = (m) => (t) => f * m * (1 - 0.05 * Math.exp(-t / 0.012) - 0.09 * smooth((t - long * 0.82) / (long * 0.18))), x = push(pair((c) => sum([saws(long, hz(1), [c ? 5 : -5], r, 0.3), 0.7], [saws(long, hz(1.262), [c ? -7 : 6], r), 0.6], [saws(long, hz(0.5), [0], r, 0.4), 0.3])), 3); o.put(by(x.map((d) => sum([filter(d.slice(), 'bp', 1500, 0.8), 1], [filter(d.slice(), 'bp', 3100, 1.2), 0.6], [filter(d, 'hp', 350), 0.25])), (t) => Math.min(1, t / 0.006) * on(-1, long, 0.03)(t)), at, 0.8, { wet: 0.4 }); }
    o.room(1.4, { dark: 0.3, lo: 400, g: 0.4 });
  });
  add('magic', 'Magic sparkle', 'A wave of the wand', 'fairy twinkle glitter wish spell kids chime', [0.8, 2, 5], 'tone pitch space', Object.assign({}, TRUE, FUN), (o, k, r) => { const long = Math.min(k.sec * 1.5, 5.4); o.put(by(o.rec(r.pick(['tree', 'tree', 'belltree']), { rate: r.range(0.85, 1.2) * k.tune, sec: long, hp: 500 }), (t) => 1 - smooth((t - long * 0.5) / (long * 0.5))), 0, 0.8, { wet: 0.5 }); const n = 18, set = [0, 2, 4, 7, 9], base = k.note(84), down = r.chance(0.25), T = k.sec * 0.6; for (let i = 0; i < n; i++) { const p = i / (n - 1), s = Math.round((down ? 1 - p : p) * 11 + r.range(-1, 1)), m = base + 12 * Math.floor(s / 5) + set[((s % 5) + 5) % 5]; o.put(chime(r, m, r.range(0.35, 0.9) * k.len, r.chance(0.7) ? 'bar' : 'glass'), T * Math.pow(p, 0.85) + r.range(0, 0.012), 0.1 * r.range(0.4, 1), { pan: r.range(-0.8, 0.8), wet: 0.7 }); } o.put(rush(r, k.sec * 0.8, { lo: 4000, hi: 11000, at: 0.5, q: 0.8, up: 1.2, down: 1.2, shake: 0.6, hz: 24 }), 0, 0.05, { wet: 0.5 }); o.room(2.3, { dark: 0.05, lo: 700, hi: 14000, g: 0.55 }); });

  const toy = (id, name, say, words, sec, zone, [lo, hi], more = 0) => add(id, name, say, words, sec, 'tone pitch space', Object.assign({}, TRUE, FUN), (o, k, r) => {
    const T = k.sec, rate = r.range(lo, hi) * k.tune; o.put(by(o.rec(zone, { rate, sec: T * 1.15, hp: 120 }), on(-1, T * 1.15, Math.min(0.25, T * 0.2))), 0, 0.8, { wet: 0.3 }); if (more && r.chance(more)) o.put(by(o.rec(zone, { rate: rate * r.range(0.9, 1.12), sec: T, hp: 120 }), on(-1, T, 0.1)), r.range(0.1, 0.25) * T, 0.5, { pan: r.pick([-0.4, 0.4]), wet: 0.3 }); o.room(1, { dark: 0.4, lo: 300, g: 0.3 });
  });
  toy('wobble', 'Wobbly saw', 'Woo-oo-oop, dizzy', 'cartoon flexatone dizzy drunk confused spring', [0.6, 1.8, 3.5], 'flexa', [0.75, 1.25]);
  toy('rattle', 'Rattle', 'A dry shiver of wood', 'vibraslap western desert snake tension teeth', [0.5, 1.5, 2.5], 'vibra', [0.75, 1.25]);
  toy('windup', 'Wind-up ratchet', 'Turning the key', 'ratchet crank toy gear mechanical clockwork', [0.4, 1.4, 3.2], 'ratchet', [0.75, 1.3]);
  toy('handsiren', 'Hand siren', 'Up it winds, and down', 'alarm fire emergency cartoon chase', [1, 3, 5.5], 'siren', [0.85, 1.12]);
  toy('sleigh', 'Sleigh bells', 'Santa is on his way', 'christmas jingle holiday winter snow', [0.8, 2.5, 4.8], 'sleigh', [0.92, 1.1], 0.4);

  // ================================================================== games and science fiction
  group('game', 'Games & sci-fi');
  const GAME = { lufs: -18, push: 0 }, one = () => 1;
  const chip = (r, long, hz, w = 0.5) => by(filter(saws(long, hz, [0], r, w), 'lp', 9000), on(0, long, 0.003));
  add('laser', 'Laser', 'Pew!', 'shoot gun space blaster scifi', [0.12, 0.35, 1.2], ALL.replace('punch ', ''), GAME, (o, k, r) => { const n = r.pick([1, 1, 2, 3]), long = k.sec / Math.pow(n, 0.8), a = r.range(2200, 4200) * k.tune, b = r.range(120, 380) * k.tune; for (let i = 0; i < n; i++) { const hz = (t) => b + (a - b) * Math.exp(-t / (long * 0.22)); o.put(by(pair((c) => sum([sine(long, hz, one, [r.pick([0.5, 1, 2]), (t) => 2.2 * Math.exp(-t / (long * 0.3))]), 0.7], [filter(saws(long, hz, [c ? 7 : -7], r), 'lp', 6500), 0.35])), (t) => Math.min(1, t / 0.0015) * Math.exp(-t / (long * 0.33)) * on(-1, long, 0.01)(t)), i * long * 0.62, 0.8, { pan: n > 1 ? (i % 2 ? 0.3 : -0.3) : 0, wet: 0.3 }); o.bass(sub({ f: 62 * k.tune, from: 220, drop: 0.02, hold: 0.01, fade: 0.05, drive: 1.8 }), i * long * 0.62, 0.4); } o.room(1.1, { dark: 0.3, lo: 400, g: 0.35 }); });
  add('cannon', 'Plasma cannon', 'Charges, then fires', 'laser blaster gun heavy weapon mech', [0.8, 1.8, 4], ALL, DRUMS, (o, k, r) => { const T = Math.min(1.2, k.sec * 0.36), t0 = k.tune, f = k.low(44, 56), L = k.len; o.put(by(filter(pair((c) => sum([sine(T, (t) => (180 + 1900 * Math.pow(t / T, 2)) * t0, one, [1.51, (t) => 2.5 * (t / T)]), 0.7], [saws(T, (t) => (90 + 950 * Math.pow(t / T, 2)) * t0, [c ? 9 : -8], r), 0.35])), 'hp', 160), (t) => Math.pow(t / T, 1.6) * on(-1, T, 0.005)(t)), 0, 0.45, { wet: 0.3 }); o.at = T; o.lead = T; thump(o, 0, f, { hold: 0.09 * L, fade: 0.22 * L, drive: 2.4, from: 5, drop: 0.03, knock: 1 }); o.put(by(pair((c) => push(sum([saws(0.9 * L, (t) => (70 + 1500 * Math.exp(-t / 0.05)) * t0, [c ? 12 : -12, 0], r), 1], [white(0.9 * L, r), 0.5]), 3)), (t) => Math.exp(-t / (0.12 * L))), 0, 0.6, { wet: 0.6 }); o.snap(puff(r, 1200, 9000, 0.014), 0, 0.6, { wet: 0.6 }); o.put(o.rec('giant', { rate: 0.8, hp: 110 }), 0, 0.5, { wet: 0.7 }); o.room(1.9 * L, { dark: 0.5, g: 0.45 }); });
  add('collect', 'Coin pick-up', 'Got one', 'game coin arcade retro 8bit point', [0.2, 0.5, 1.2], 'tone pitch space', GAME, (o, k, r) => { const m = k.note(83), up = r.pick([7, 9, 12, 4]), a = 0.07 * k.len; o.put(chip(r, a, mtof(m)), 0, 0.5, { wet: 0.15 }); o.put(by(filter(saws(0.6 * k.len, mtof(m + up), [0], r, 0.5), 'lp', 9000), (t) => Math.min(1, t / 0.002) * Math.exp(-t / (0.14 * k.len))), a, 0.55, { wet: 0.2 }); o.room(0.6, { dark: 0.2, lo: 500, g: 0.25 }); });
  add('jump', 'Jump', 'Hop!', 'game arcade retro 8bit bounce', [0.12, 0.28, 0.7], 'tone pitch space', GAME, (o, k, r) => { const T = k.sec, a = r.range(190, 300) * k.tune, up = r.range(1.4, 2.4); o.put(by(filter(saws(T, (t) => a * Math.pow(2, up * Math.pow(t / T, 0.75)), [0], r, r.pick([0.5, 0.25])), 'lp', 7000), (t) => on(0, T, 0.004)(t) * (1 - 0.6 * (t / T))), 0, 0.6, { wet: 0.12 }); o.room(0.5, { g: 0.25, lo: 400 }); });
  add('levelup', 'Level up', 'A little fanfare', 'game win arcade achievement 8bit success', [0.6, 1.4, 3], 'bass tone pitch space', GAME, (o, k, r) => { const m = k.note(60), run = r.pick([[0, 4, 7, 12, 16, 19, 24], [0, 7, 12, 7, 12, 19, 24], [0, 2, 4, 7, 9, 12, 16, 24]]), gap = (k.sec * 0.45) / run.length; run.forEach((s, i) => { const last = i === run.length - 1; o.put(last ? by(sum(...[0, 4, 7].map((x) => [filter(saws(k.sec * 0.7, mtof(m + s - 12 + x + 12), [0], r, 0.5), 'lp', 8000), 0.35])), (t) => Math.min(1, t / 0.003) * Math.exp(-t / (k.sec * 0.22)) * (0.8 + 0.2 * Math.cos(TAU * 11 * t))) : chip(r, gap * 0.92, mtof(m + s), 0.25), i * gap, last ? 0.8 : 0.45, { wet: 0.25, pan: last ? 0 : mix(-0.3, 0.3, i / run.length) }); }); o.bass(tone(k.sec * 0.5, mtof(m) / 4, (t) => Math.exp(-t / (k.sec * 0.15)), 1.6), run.length * gap - gap, 0.3); o.room(1, { dark: 0.2, lo: 400, g: 0.3 }); o.lead = (run.length - 1) * gap; });
  add('gameover', 'Game over', 'Try again', 'lose fail arcade 8bit death end', [0.8, 1.8, 4], 'bass tone pitch space', GAME, (o, k, r) => { const m = k.note(67), run = r.pick([[0, -1, -2, -3, -7], [0, -3, -6, -9, -12], [0, -5, -3, -8, -12]]), u = k.sec / 6.5; run.forEach((s, i) => { const last = i === run.length - 1, long = last ? u * 2.4 : u * 0.86, f = mtof(m + s); o.put(by(filter(saws(long, (t) => f * (1 + (last ? 0.018 * Math.sin(TAU * 6 * t) - 0.1 * (t / long) : 0)), [0], r, 0.5), 'lp', 6000), (t) => on(0, long, 0.004)(t) * (last ? 1 - 0.7 * (t / long) : 1)), i * u, 0.5, { wet: 0.2 }); o.bass(tone(long, f / 4, (t) => on(0, long, 0.006)(t) * (1 - 0.5 * (t / long)), 1.7), i * u, 0.35); }); o.room(0.8, { dark: 0.3, lo: 300, g: 0.3 }); });
  add('blast8', '8-bit explosion', 'Boom, in big pixels', 'game retro arcade noise bomb', [0.3, 0.9, 2.5], 'bass tone pitch grit space', GAME, (o, k, r) => { const T = k.sec, a = r.int(1, 8), b = r.int(16, 60); o.put(by(crush(white(T, r), (t) => (a + (b - a) * Math.pow(t / T, 0.7)) / k.tune, 4), (t) => Math.min(1, t / 0.001) * Math.exp(-t / (T * 0.28)) * on(-1, T, 0.02)(t)), 0, 0.8, { wet: 0.12 }); o.bass(sub({ f: 48 * k.tune, from: 210, drop: 0.05, hold: 0.05 * k.len, fade: 0.16 * k.len, drive: 2.6 }), 0, 0.7); o.room(0.7, { g: 0.25, lo: 300 }); });
  add('powerup', 'Power up', 'Stronger with every step', 'game charge boost energy rise', [0.4, 1.1, 3], 'bass tone pitch space', GAME, (o, k, r) => { const T = k.sec, m = k.note(52), n = r.int(10, 16), set = r.pick([[0, 4, 7], [0, 3, 7], [0, 5, 7]]), hz = (t) => { const i = Math.min(n - 1, Math.floor((t / T) * n)); return mtof(m + 12 * Math.floor(i / 3) + set[i % 3]); }; o.put(by(filter(pair((c) => sum([saws(T, hz, [c ? 7 : -7], r, 0.4), 0.7], [saws(T, (t) => hz(t) * 2, [c ? -4 : 5], r), 0.3])), 'lp', (t) => 700 + 6500 * (t / T)), (t) => (0.5 + 0.5 * (t / T)) * on(0, T, 0.008)(t)), 0, 0.5, { wet: 0.3 }); o.put(chime(r, m + 12 * Math.floor((n - 1) / 3) + 12, 0.9, 'glass'), T, 0.35, { wet: 0.6 }); o.bass(tone(T, (t) => 45 * Math.pow(2, 0.8 * (t / T)) * k.tune, (t) => smooth(t / (T * 0.4)) * on(-1, T, 0.01)(t), 1.8), 0, 0.35); o.room(1.3, { dark: 0.2, lo: 400, g: 0.4 }); o.lead = T; });
  add('teleport', 'Teleport', 'Here, then somewhere else', 'beam vanish magic scifi portal', [0.6, 1.6, 4], ALL.replace('punch ', ''), GAME, (o, k, r) => { const T = k.sec * 0.62, t0 = k.tune; for (let i = 0; i < 34; i++) { const at = T * Math.pow(r.float(), 0.7) * 0.95, long = r.range(0.06, 0.2), a = r.range(500, 2600) * t0, up = r.chance(0.75) ? r.range(1.3, 2.4) : r.range(0.5, 0.8); o.put(sine(long, (t) => a * Math.pow(up, t / long) * (1 + at / T), (t) => Math.pow(Math.sin((Math.PI * t) / long), 1.5), [1.5, 0.8]), at, 0.16 * (0.4 + at / T), { pan: r.range(-0.9, 0.9), wet: 0.7 }); } o.put(rush(r, T * 1.08, { lo: 400 * t0, hi: 9000 * t0, at: 0.93, up: 2.4, q: 1, shake: 0.6, hz: 28, pan: [0, 0] }), 0, 0.5, { wet: 0.5 }); o.put(by(pair((c) => sine(0.5 * k.len, (t) => (140 + 2600 * Math.exp(-t / 0.045)) * t0 * (c ? 1.01 : 1), one, [0.5, 1.5])), (t) => Math.exp(-t / (0.09 * k.len))), T, 0.5, { wet: 0.8 }); o.bass(sub({ f: 50 * t0, from: 190, hold: 0.04, fade: 0.14, drive: 1.9 }), T, 0.7); o.room(2.2, { dark: 0.2, lo: 350, hi: 11000, g: 0.5 }); o.lead = T; });
  add('shield', 'Force field', 'A humming wall of energy. Loops', 'energy shield electric hum scifi barrier', [1.5, 4, 15], 'bass tone pitch grit', Object.assign({}, GAME, { top: 4, loop: true, lufs: -20 }), (o, k, r) => { const T = k.sec, f = k.fit(k.low(48, 58)), n = 1 + Math.round(T * r.range(0.4, 0.9)), fast = Math.round(T * r.range(5, 8)), a = r.float() * TAU; o.bass(tone(T, f, (t) => 0.8 + 0.12 * Math.cos((TAU * n * t) / T + a), k.hot(2), true), 0, 0.8); o.put(pair((c) => make(T, (t) => { let x = 0; const open = 5 + 6 * (0.5 + 0.5 * Math.cos((TAU * n * t) / T + a + c * 0.7)); for (let h = 2; h < 26; h++) x += (Math.sin(TAU * f * h * t + h * h * 0.37 + c * h * 0.3) / Math.sqrt(h)) * Math.exp(-h / open); return x * (0.8 + 0.2 * Math.cos((TAU * fast * t) / T)); })), 0, 0.24, { held: true, as: 'hum' }); o.put(by(filter(pair(() => pink(T * 1.25, r)), 'bp', 2400 * k.tune, 1.2), (t) => 0.6 + 0.4 * Math.sin((TAU * n * t) / T)), 0, 0.12); });
  add('scan', 'Scanner', 'Searching, back and forth', 'radar sonar scifi search beep analyze', [0.6, 2, 8], 'tone pitch space', Object.assign({}, GAME, { lufs: -20 }), (o, k, r) => { const n = Math.max(1, Math.round(k.sec / r.range(0.8, 1.1))), u = k.sec / n, a = r.range(420, 760) * k.tune, up = r.range(1.6, 2.6); for (let i = 0; i < n; i++) { o.put(by(pair((c) => sine(u * 0.92, (t) => a * Math.pow(2, up * Math.sin((Math.PI * t) / (u * 0.92))) * (c ? 1.006 : 1), one, [2, 0.5])), (t) => Math.pow(Math.sin((Math.PI * t) / (u * 0.92)), 0.8) * (0.7 + 0.3 * Math.sin(TAU * 38 * t))), i * u, 0.35, { wet: 0.5 }); o.put(chime(r, midi(a * 5), 0.25, 'marimba'), i * u + u * 0.46, 0.3, { wet: 0.6 }); } o.room(1.8, { dark: 0.2, lo: 500, g: 0.45 }); });
  add('warp', 'Warp speed', 'Winds up, and gone', 'space hyper jump fast engine rocket', [1.2, 3, 8], ALL, DRUMS, (o, k, r) => { const T = k.sec * 0.55, t0 = k.tune, f = k.low(41, 52), L = k.len; o.put(by(filter(pair((c) => saws(T, (t) => 55 * Math.pow(2, 4.4 * Math.pow(t / T, 2.2)) * t0, [-12, 1, c ? 14 : -15], r)), 'lp', (t) => 300 + 8000 * Math.pow(t / T, 2)), (t) => (0.12 + 0.88 * Math.pow(t / T, 2)) * smooth(t / 0.1) * on(-1, T, 0.004)(t)), 0, 0.36, { wet: 0.4 }); o.put(rush(r, T, { lo: 200, hi: 8000, at: 0.97, up: 3, q: 0.7, pan: [0, 0] }), 0, 0.6, { wet: 0.3 }); o.bass(tone(T, (t) => f * Math.pow(2, 0.7 * Math.pow(t / T, 2)), (t) => Math.pow(t / T, 1.6) * on(-1, T, 0.008)(t), 2), 0, 0.5); o.at = T; o.lead = T; thump(o, 0, f, { hold: 0.12 * L, fade: 0.3 * L, drive: 2.1 }); o.put(o.rec('gran', { rate: 0.75, hp: 100 }), 0, 0.6, { wet: 0.9 }); o.snap(puff(r, 900, 9000, 0.02), 0, 0.6, { wet: 0.8 }); o.put(by(filter(pair(() => pink(1.4 * L, r)), 'bp', (t) => 200 + 6500 * Math.exp(-t / (0.22 * L)), 0.6), (t) => Math.exp(-t / (0.3 * L))), 0, 1, { wet: 0.7 }); o.room(2.6 * L, { dark: 0.4, g: 0.5 }); });
  add('robot', 'Robot moves', 'Small motors at work', 'servo machine mechanical arm android', [0.4, 1.3, 5], 'tone pitch grit space', Object.assign({}, GAME, { lufs: -20 }), (o, k, r) => { let t = 0; while (t < k.sec - 0.08) { const long = Math.min(k.sec - t, r.range(0.12, 0.4)), a = r.range(170, 520) * k.tune, b = r.range(170, 620) * k.tune, hz = (x) => a * Math.pow(b / a, smooth(x / long)); o.put(by(filter(push(sum([saws(long, hz, [0], r, 0.3), 0.7], [sine(long, (x) => hz(x) * 7.03, one, [0.143, 1.5]), 0.3]), 1.5), 'bp', (x) => hz(x) * 4.2, 0.7), on(0, long, 0.012)), t, 0.8, { wet: 0.2 }); o.put(ring([[1900, 1, 0.018], [3700, 0.6, 0.012], [520, 0.7, 0.025]], r), t + long, 0.22, { wet: 0.3, as: 'tick' }); t += long + (r.chance(0.5) ? r.range(0.04, 0.16) : 0.01); } o.room(0.6, { dark: 0.3, lo: 300, g: 0.3 }); });

  // ================================================================== horror
  group('horror', 'Horror');
  add('scare', 'Jump scare', 'Behind you!', 'shock scream sting orchestra fright', [1, 2.6, 6], ALL, ORCH, (o, k, r) => {
    const L = k.len, f = k.low(40, 50), m = k.note(76); thump(o, 0, f, { hold: 0.18 * L, fade: 0.36 * L, drive: 2.3, knock: 0.9 });
    for (let i = 0; i < 9; i++) o.put(o.rec('spic', { note: m + r.range(-7, 9), hp: 220 }), r.range(0, 0.012), 0.55, { pan: r.range(-0.8, 0.8), wet: 0.7 });
    for (let i = 0; i < 6; i++) o.put(by(o.rec('trem', { note: m + r.range(-9, 8), hp: 220, from: 0.35, rate: (t) => Math.pow(2, (-1.5 * t) / 12 / L), sec: 1.9 * L, long: 2.4 * L }), (t) => Math.min(1, t / 0.006) * dies(0.35 * L, 0.42 * L)(t)), 0, 0.75, { pan: r.range(-0.8, 0.8), wet: 0.7 });
    o.put(push(o.rec('bowcym', { rate: r.range(0.6, 0.9), hp: 300, from: 0.8, sec: 1.4 * L }), 2), 0, 0.3, { wet: 0.6 }); o.put(o.rec('stac', { note: k.note(41), hp: 95 }), 0, 0.6, { wet: 0.7 }); o.put(o.rec('stac', { note: k.note(41) + 1, hp: 95 }), 0, 0.5, { wet: 0.7 }); o.put(o.rec('gran', { rate: 0.75, hp: 100 }), 0, 0.7, { wet: 0.8 }); o.snap(puff(r, 1500, 9000, 0.014), 0, 0.5, { wet: 0.6 });
    o.room(3 * L, { dark: 0.55, hi: 6500, g: 0.55 });
  });
  add('drone', 'Dark drone', 'Something is wrong here. Loops', 'ominous background tension ambient evil', [4, 12, 30], 'bass tone pitch grit space', Object.assign({}, DRUMS, { top: 5, loop: true, lufs: -20 }), (o, k, r) => {
    const T = k.sec, W = T * 1.25, f = k.fit(k.low(38, 47)), n = 1 + Math.round(T / 9), a = r.float() * TAU, w = wander(r, 0.4, W + 1), v = wander(r, 0.3, W + 1), odd = r.pick([1.06, 1.414, 1.498]);
    o.bass(tone(T, f, (t) => 0.82 + 0.14 * Math.cos((TAU * n * t) / T + a), k.hot(1.7), true), 0, 0.85);
    o.put(by(steep(filter(pair((c) => sum([saws(W, f * 2, [-4, c ? 7 : -8], r), 0.6], [saws(W, f * 2 * odd, [c ? 5 : -6], r), 0.35], [saws(W, f * 4.02, [c ? -9 : 8], r), 0.2])), 'lp', (t) => 260 + 420 * (0.5 + 0.5 * w(t)), 1.4), 'hp', 110), (t) => 0.7 + 0.3 * v(t)), 0, 0.3, { wet: 0.4 });
    o.put(by(stretchTo(o, 'bowcym', r.range(0.24, 0.34), W, r), (t) => 0.35 + 0.65 * Math.max(0, w(t + 0.5))), 0, 0.5, { wet: 0.8 }); o.put(by(filter(pair(() => pink(W, r)), 'bp', (t) => 480 + 260 * v(t), 1.6), (t) => 0.4 + 0.4 * w(t + 0.2)), 0, 0.35, { wet: 0.5 });
    o.room(4, { dark: 0.7, hi: 3500, g: 0.5 });
  });
  /** A recording made as long as needed: played slowly, forwards and backwards in turn. */
  const stretchTo = (o, id, rate, sec, r) => { const x = pair(() => new Float32Array(Math.round(sec * SR))); for (let t = 0, i = 0; t < sec; i++) { const long = Math.min(5, 6.2 / rate / 2), y = o.rec(id, { rate, from: i % 2 ? long * rate + 0.4 : 0.4, back: !!(i % 2), sec: long, hp: 180 }); by(y, (s) => Math.sin((Math.PI * s) / long)); y.forEach((d, c) => { const a = Math.round(t * SR); for (let j = 0; j < d.length && a + j < x[c].length; j++) x[c][a + j] += d[j]; }); t += long / 2; } return as('cym', x); };
  add('scrape', 'Metal scrape', 'Fingernails on steel', 'screech knife scratch creepy train', [0.8, 2.4, 6], 'tone pitch grit space', Object.assign({}, DRUMS, { lufs: -16, push: 0 }), (o, k, r) => {
    const T = k.sec, w = wander(r, 7, T + 1), v = wander(r, 2, T + 1), f = r.range(520, 900) * k.tune, x = o.rec('bowcym', { rate: (t) => (0.42 + 0.12 * v(t)) * k.tune, from: r.range(0.3, 1.5), sec: T, hp: 220 }), env = (t) => Math.pow(Math.sin(Math.PI * Math.min(1, t / T)), 0.6) * (0.65 + 0.35 * w(t));
    o.put(by(push(x, 2.5), env), 0, 0.8, { wet: 0.7 }); o.put(by(pair((c) => { const y = saws(T, (t) => f * (1 + 0.16 * v(t + 0.3) + 0.03 * w(t * 3)), [c ? 9 : -8], r, 0.2); return sum([filter(y.slice(), 'bp', (t) => 2300 + 700 * v(t), 5), 1], [filter(y, 'bp', (t) => 4100 + 900 * w(t), 6), 0.7]); }), (t) => env(t) * clamp(0.3 + w(t * 1.7), 0, 1)), 0, 0.4, { wet: 0.7, as: 'metal' }); o.room(2.8, { dark: 0.3, lo: 300, g: 0.6 });
  });
  const breath = (r, T, path, env) => { const x = pair(() => white(T, r)); return by(as('breath', x.map((d) => sum([filter(d.slice(), 'bp', (t) => path(t)[0], 4), 1], [filter(d.slice(), 'bp', (t) => path(t)[1], 6), 0.7], [filter(d, 'bp', (t) => path(t)[2], 4), 0.35]))), env); };
  add('breathing', 'Ghost breath', 'Very close to your ear', 'exhale whisper creepy spirit haunted', [1, 3, 8], 'bass tone pitch space', { lufs: -21, push: 0 }, (o, k, r) => {
    const T = k.sec, a = 0.4, t0 = k.tune, w = wander(r, 11, T + 1); // in, then out
    o.put(carry(breath(r, T * a, (t) => [(420 + 260 * (t / (T * a))) * t0, (1500 + 500 * (t / (T * a))) * t0, 3300 * t0], (t) => Math.pow(Math.sin((Math.PI * t) / (T * a)), 1.2) * (0.85 + 0.15 * w(t))), one, () => -0.35), 0, 0.5, { wet: 0.7 });
    o.put(carry(breath(r, T * (1 - a), (t) => { const p = t / (T * (1 - a)); return [(760 - 320 * p) * t0, (1250 - 300 * p) * t0, 2700 * t0]; }, (t) => { const p = t / (T * (1 - a)); return Math.pow(Math.sin(Math.PI * Math.pow(p, 0.6)), 1.1) * (0.8 + 0.2 * w(t + 1)); }), one, () => 0.3), T * a, 0.9, { wet: 0.8 });
    o.bass(tone(T * 0.6, k.low(44, 54), (t) => Math.pow(Math.sin((Math.PI * t) / (T * 0.6)), 2), 1.6), T * 0.4, 0.12); o.room(2.8, { dark: 0.4, lo: 350, g: 0.7 });
  });
  add('whispers', 'Whispers', 'You can’t make out the words', 'voices haunted creepy talk mind', [1.2, 3.5, 12], 'tone pitch space', { lufs: -22, push: 0 }, (o, k, r) => {
    const vowels = [[700, 1150, 2600], [420, 1950, 2700], [360, 900, 2400], [540, 1700, 2500], [450, 1200, 2300]]; for (let v = 0; v < 3; v++) { const pan = [-0.8, 0.75, 0][v] + r.range(-0.1, 0.1); for (let t = r.float() * 0.3; t < k.sec - 0.15;) { const long = r.range(0.07, 0.19), a = r.pick(vowels), b = r.pick(vowels), s = r.chance(0.35); o.put(breath(r, long, (x) => a.map((f, i) => mix(f, b[i], x / long) * k.tune * (v === 1 ? 1.12 : 1)), (x) => Math.pow(Math.sin((Math.PI * x) / long), 0.8)), t, 0.8 * r.range(0.4, 1), { pan, wet: 0.8, as: 'voice' }); if (s) o.put(by(filter(white(0.08, r), 'bp', r.range(4500, 7000), 1.4), (x) => Math.sin((Math.PI * x) / 0.08)), t - 0.05, 0.25, { pan, wet: 0.7 }); t += long * r.range(0.8, 1.1) + (r.chance(0.16) ? r.range(0.15, 0.4) : 0); } } o.room(3, { dark: 0.3, lo: 450, g: 0.6 });
  });
  add('creak', 'Creaking door', 'Slowly, slowly', 'old wood hinge haunted floor', [0.7, 2, 6], 'tone pitch space', { lufs: -19, push: 0 }, (o, k, r) => {
    const T = k.sec, w = wander(r, 2.6, T + 1), v = wander(r, 17, T + 1), f = r.range(300, 460) * k.tune, x = new Float32Array(Math.round(T * SR)); const env = (t) => Math.pow(Math.sin(Math.PI * Math.min(1, t / T)), 0.4) * clamp(0.62 + 0.6 * w(t + 0.4), 0, 1);
    for (let t = 0.01; t < T - 0.02;) { const a = Math.round(t * SR), g = env(t) * r.range(0.6, 1); for (let i = 0; i < 22 && a + i < x.length; i++) x[a + i] += g * (i < 5 ? i / 5 : Math.exp(-(i - 5) / 5)); t += 1 / (34 + 46 * (0.5 + 0.5 * w(t)) + 9 * v(t)) * r.range(0.86, 1.14); } // wood sticks and slips, dozens of times a second
    const bend = (t) => 1 + 0.2 * w(t); o.put(pair((c) => sum(...[[1, 7, 1], [2.3, 9, 0.9], [3.65, 10, 0.75], [5.8, 11, 0.6], [8.4, 9, 0.35]].map(([m, q, g]) => [filter(x.slice(), 'bp', (t) => f * m * bend(t) * (c ? 1.012 : 1), q), g]))), 0, 3, { wet: 0.5 }); o.room(1.5, { dark: 0.5, lo: 250, g: 0.45 });
  });
  add('musicbox', 'Creepy music box', 'A lullaby that is slowing down', 'toy child doll haunted melody', [2.5, 6, 14], 'tone pitch space', { lufs: -21, push: 0 }, (o, k, r) => {
    const m = k.note(79), scale = [0, 2, 3, 5, 7, 8, 11, 12], n = 11, tune = [4]; while (tune.length < n) tune.push(clamp(tune[tune.length - 1] + r.pick([-2, -1, -1, 1, 1, 2, 3]), 0, 7)); tune[n - 1] = 0; let t = 0; const u = k.sec / (n * 1.32);
    tune.forEach((s, i) => { const p = i / (n - 1), low = i % 4 === 0; for (const [d, g] of low ? [[scale[s], 1], [r.pick([-12, -5, -9]), 0.5]] : [[scale[s], 1]]) { const x = ring(body('tine', mtof(m + d + r.range(-0.12, 0.05) - 0.5 * p * p), 1.7, r), r); o.put(x, t + r.range(0, 0.012), 0.4 * g * r.range(0.75, 1), { pan: r.range(-0.25, 0.25), wet: 0.6 }); } o.put(ring([[3100, 1, 0.01], [5200, 0.6, 0.007]], r), t + u * 0.5, 0.03, { wet: 0.4 }); t += u * (0.8 + 0.95 * p * p) * r.range(0.96, 1.04); }); o.room(2.8, { dark: 0.3, lo: 450, g: 0.55 });
  });
  add('monster', 'Monster growl', 'Something large is breathing', 'beast creature roar demon zombie', [0.8, 2.2, 6], ALL.replace('punch ', ''), { push: 1 }, (o, k, r) => {
    const T = k.sec, w = wander(r, 27, T + 1), v = wander(r, 3, T + 1), f = r.range(46, 68) * k.tune, hz = (t) => f * (1 + 0.24 * w(t) + 0.18 * v(t) + 0.35 * Math.sin((Math.PI * t) / T)), env = (t) => Math.pow(Math.sin(Math.PI * Math.pow(t / T, 0.75)), 0.8) * (0.8 + 0.2 * v(t)), open = (t) => Math.sin((Math.PI * t) / T);
    o.put(by(steep(pair((c) => { const raw = push(sum([saws(T, hz, [0, 31], r), 1], [saws(T, (t) => hz(t) * 0.5, [c ? 12 : -12], r, 0.2), 0.7], [by(white(T, r), (t) => 0.35 + 0.35 * w(t * 0.9 + 0.1)), 0.5]), 3); return push(sum([filter(raw.slice(), 'bp', (t) => 270 + 260 * open(t), 3), 1], [filter(raw.slice(), 'bp', (t) => 720 + 520 * open(t), 4), 0.8], [filter(raw, 'bp', (t) => 1900 + 500 * open(t), 4), 0.35]), 2.5); }), 'hp', 110), env), 0, 0.8, { wet: 0.5, as: 'voice' });
    o.bass(tone(T, k.low(41, 50), env, k.hot(2.2)), 0, 0.7); o.room(2.2, { dark: 0.6, g: 0.45 });
  });

  // ================================================================== weather and nature
  group('nature', 'Weather & nature');
  const BED = { loop: true, lufs: -22, push: -2 };
  const drops = (r, n, lo, hi) => batch(n, () => { const x = make(0.012, () => 0), h = hiss(r), long = r.range(0.0006, 0.0028) * SR; for (let i = 0; i < x.length; i++) x[i] = h() * Math.exp(-i / long); return push(filter(x, 'bp', lo * Math.pow(hi / lo, r.float()), r.range(1.2, 4)), 0.4); });
  function rainfall(o, r, W, { body: g0, many, near, dark }) {
    const w = wander(r, 0.8, W + 1), v = wander(r, 0.5, W + 1); o.put(by(filter(filter(pair(() => pink(W, r)), 'hp', dark ? 350 : 800), 'lp', dark ? 6500 : 9500), (t) => 0.88 + 0.12 * w(t)), 0, g0);
    const small = drops(r, 48, 1800, 9500), big = drops(r, 24, 700, 3200); for (let i = 0; i < many * W; i++) o.put(small[r.int(0, 47)], r.float() * W, 0.5 * Math.pow(r.float(), 3), { pan: r.range(-1, 1), as: 'water' }); for (let i = 0; i < near * W; i++) o.put(big[r.int(0, 23)], r.float() * W, 0.5 * Math.pow(r.float(), 2), { pan: r.range(-0.8, 0.8), as: 'water' }); for (let i = 0; i < near * W * 0.5; i++) o.put(bubble(r.range(700, 2600), r.range(0.004, 0.011), 0.4), r.float() * W, 0.16 * r.float() * (1 + 0.5 * v(1)), { pan: r.range(-0.8, 0.8) });
  }
  add('rain', 'Rain', 'Steady, on leaves and ground. Loops', 'weather water calm storm sleep window', [4, 10, 30], 'tone', BED, (o, k, r) => rainfall(o, r, k.sec * 1.25, { body: r.range(0.16, 0.3), many: 230, near: r.range(14, 34) }));
  add('storm', 'Heavy storm', 'Rain, wind and far thunder. Loops', 'weather thunder wind rain hurricane night', [6, 14, 30], 'bass tone', Object.assign({}, BED, { lufs: -19 }), (o, k, r) => {
    const T = k.sec, W = T * 1.25, w = wander(r, 0.45, W + 1), v = wander(r, 1.3, W + 1); rainfall(o, r, W, { body: 0.42, many: 260, near: 40, dark: true });
    o.put(by(filter(pair(() => pink(W, r)), 'bp', (t) => 420 + 260 * w(t), 0.9), (t) => 0.45 + 0.4 * w(t) + 0.12 * v(t)), 0, 1.1);
    const at = T * r.range(0.3, 0.5); for (let i = 0, t = at; i < 11; i++, t += r.range(0.08, 0.45)) o.put(puff(r, 110, 520 - 20 * i, r.range(0.12, 0.4), { rise: 0.03, drive: 4, shared: 0.3 }), t, 0.5 * Math.pow(0.86, i), { held: true, pan: r.range(-0.5, 0.5) }); o.bass(sub({ f: 41, from: 44, rise: 0.12, hold: 0.7, fade: 0.6, drive: 1.7 }), at, 0.55);
  });
  add('wind', 'Wind', 'It howls around the house. Loops', 'weather storm cold desert mountain air', [4, 10, 30], 'tone pitch', BED, (o, k, r) => {
    const W = k.sec * 1.25, a = wander(r, 0.35, W + 1), b = wander(r, 0.5, W + 1), c = wander(r, 1.6, W + 1), t0 = k.tune, howl = r.range(5, 11), air = () => pair(() => pink(W, r));
    o.put(by(filter(air(), 'bp', (t) => (380 + 230 * a(t) + 40 * c(t)) * t0, 1), (t) => 0.55 + 0.4 * a(t) + 0.08 * c(t)), 0, 1); o.put(by(filter(filter(air(), 'bp', (t) => (820 + 330 * b(t) + 50 * c(t)) * t0, howl), 'bp', (t) => (820 + 330 * b(t) + 50 * c(t)) * t0, howl * 0.6), (t) => Math.pow(clamp(0.45 + 0.6 * b(t), 0, 1), 1.5)), 0, 1.5); o.put(by(filter(air(), 'bp', 3800, 0.5), (t) => 0.2 + 0.2 * a(t + 0.4)), 0, 0.3);
  });
  add('waves', 'Ocean waves', 'They roll in and draw back. Loops', 'sea beach water surf calm summer', [8, 14, 30], 'tone', BED, (o, k, r) => {
    const T = k.sec, W = T * 1.25, n = Math.max(1, Math.round(T / r.range(6, 7.5))), u = T / n, crash = r.range(0.34, 0.44), vary = batch(n, () => r.range(0.7, 1)), part = (t) => ({ p: (t % u) / u, g: vary[Math.floor(t / u) % n] }), swell = (t) => { const { p, g } = part(t); return g * (p < crash ? Math.pow(p / crash, 2.4) : Math.pow(1 - (p - crash) / (1 - crash), 1.6)); }, foam = (t) => { const { p, g } = part(t), q = (p - crash * 0.92) / (1 - crash * 0.92); return q < 0 ? 0.04 : g * (Math.min(1, q / 0.06) * Math.exp(-q * 3.4) + 0.04); }, air = () => pair(() => pink(W, r));
    o.put(by(filter(filter(air(), 'hp', 110), 'lp', (t) => 320 + 1900 * swell(t)), (t) => 0.12 + 0.9 * swell(t)), 0, 1); o.put(by(filter(air(), 'hp', (t) => 1500 + 1800 * (1 - foam(t))), foam), 0, 1); const f = drops(r, 30, 2500, 9000); for (let i = 0; i < 90 * W; i++) { const t = r.float() * W; o.put(f[r.int(0, 29)], t, 0.35 * foam(t) * Math.pow(r.float(), 2), { pan: r.range(-1, 1), as: 'water' }); }
  });
  add('thunder', 'Thunder', 'A crack, then it rolls away', 'storm lightning weather sky', [2.5, 6, 12], ALL.replace('pitch ', ''), { push: 1.5 }, (o, k, r) => {
    const T = k.sec, near = r.float(); for (let i = 0, t = 0; i < 9; i++, t += r.range(0.012, 0.07)) o.snap(puff(r, 700, 9000 - 500 * i, r.range(0.008, 0.035)), t, (0.25 + 0.5 * near) * Math.pow(0.88, i), { pan: r.range(-0.7, 0.7), wet: 0.5 });
    const f = k.low(37, 45); for (let i = 0, t = 0.02; i < 24 && t < T * 0.82; i++, t += r.range(0.05, 0.42) * (T / 6)) { const g = Math.pow(1 - t / T, 1.3) * r.range(0.45, 1); o.put(puff(r, 115, 420 + 1600 * Math.exp(-t / 0.5), r.range(0.12, 0.42), { rise: 0.015, drive: 5, shared: 0.3 }), t, 0.6 * g, { pan: r.range(-0.7, 0.7), wet: 0.7 }); }
    o.bass(tone(T * 0.8, f, ((w) => (t) => smooth(t / 0.03) * Math.pow(1 - t / (T * 0.8), 1.5) * (0.8 + 0.2 * w(t)))(wander(r, 2.2, T)), k.hot(2.2)), 0.01, 0.5); o.room(4 * Math.min(1.4, k.len), { dark: 0.9, hi: 2600, g: 0.6 });
  });
  add('campfire', 'Campfire', 'Crackles and pops. Loops', 'fire wood burn cozy fireplace night', [4, 10, 30], 'tone', BED, (o, k, r) => {
    const W = k.sec * 1.25, w = wander(r, 6, W + 1), v = wander(r, 0.7, W + 1), air = () => pair(() => pink(W, r)); o.put(by(filter(filter(air(), 'hp', 120), 'lp', 520), (t) => 0.5 + 0.3 * w(t) + 0.15 * v(t)), 0, 0.5); o.put(by(filter(air(), 'hp', 2600), (t) => 0.6 + 0.3 * v(t)), 0, 0.14); const c = drops(r, 40, 900, 7500); let t = 0;
    while (t < W) { const cluster = r.chance(0.25) ? r.int(3, 9) : 1; for (let i = 0; i < cluster; i++) o.put(c[r.int(0, 39)], t + i * r.range(0.006, 0.04), 1.1 * Math.pow(r.float(), 2.2), { pan: r.range(-0.5, 0.5), as: 'crackle' }); if (r.chance(0.1)) o.put(sum([ring([[r.range(420, 900), 1, 0.03], [r.range(1200, 2100), 0.8, 0.02]], r), 0.6], [puff(r, 800, 6000, 0.004)[0], 0.9]), t, r.range(0.3, 0.8), { pan: r.range(-0.4, 0.4), as: 'wood' }); t += -Math.log(1 - r.float() * 0.999) / 11; }
  });
  add('crickets', 'Crickets', 'A warm night in the country. Loops', 'night insects summer nature awkward silence', [3, 8, 30], 'tone pitch', Object.assign({}, BED, { lufs: -26 }), (o, k, r) => {
    const T = k.sec, W = T * 1.25; for (let c = 0; c < 4; c++) { const f = r.range(3900, 5200) * k.tune, hz = r.range(26, 34), n = r.int(3, 5), g = [1, 0.55, 0.35, 0.2][c], pan = [-0.5, 0.65, 0.1, -0.85][c], count = Math.max(1, Math.round(T / r.range(0.42, 0.75))), u = T / count, x = make(n / hz, (t) => { const p = (t * hz) % 1; return p < 0.62 ? Math.sin(TAU * f * t + 0.6 * Math.sin(TAU * 90 * t)) * Math.pow(Math.sin((Math.PI * p) / 0.62), 1.4) : 0; }), off = r.float() * u; for (let i = 0; i < count; i++) if (r.chance(0.93)) o.put(x, off + i * u + r.range(-0.012, 0.012), 0.4 * g * r.range(0.85, 1), { pan, held: true }); }
    o.put(by(filter(filter(pair(() => pink(W, r)), 'bp', 4700 * k.tune, 9), 'bp', 4700 * k.tune, 6), (t) => 0.75 + 0.25 * Math.sin(TAU * 31 * t)), 0, 0.8); o.put(filter(pair(() => pink(W, r)), 'lp', 700), 0, 0.12);
  });
  add('birds', 'Birds', 'Morning in the garden. Loops', 'nature forest morning spring chirp', [4, 10, 30], 'tone pitch space', Object.assign({}, BED, { lufs: -25 }), (o, k, r) => {
    const T = k.sec, W = T * 1.25, birds = batch(5, (i) => ({ f: r.range(2300, 5200) * k.tune, notes: batch(r.int(2, 6), () => [r.range(0.045, 0.14), r.range(-0.35, 0.35), r.range(-0.4, 0.4), r.range(0.02, 0.08), r.chance(0.25) ? r.range(28, 55) : 0]), pan: r.range(-0.9, 0.9), g: r.range(0.25, 1), gap: r.range(1.7, 4) }));
    for (const b of birds) for (let t = r.float() * b.gap; t < T - 0.2; t += b.gap * r.range(0.6, 1.4)) { let a = t; for (const [long, from, to, rest, trill] of b.notes) { const x = sine(long, (s) => b.f * Math.pow(2, mix(from, to, s / long) + (trill ? 0.09 * Math.sin(TAU * trill * s) : 0) + 0.14 * Math.sin((Math.PI * s) / long)), (s) => Math.pow(Math.sin((Math.PI * s) / long), 0.8), [2, 0.12]); o.put(x, a, 0.3 * b.g, { pan: b.pan, held: true, wet: 0.7 }); a += long + rest; } }
    o.put(by(filter(filter(pair(() => pink(W, r)), 'hp', 250), 'lp', 2600), ((w) => (t) => 0.7 + 0.3 * w(t))(wander(r, 0.6, W + 1))), 0, 0.07); o.room(1.5, { dark: 0.5, lo: 900, g: 0.5 });
  });
  add('stream', 'Stream', 'Water over stones. Loops', 'river brook water flow nature calm', [4, 10, 30], 'tone', BED, (o, k, r) => { const W = k.sec * 1.25, w = wander(r, 1.2, W + 1); const b = batch(60, () => { const f = 380 * Math.pow(7, r.float()); return bubble(f, Math.min(0.035, 11 / f) * r.range(0.6, 1.4), r.range(0.05, 0.5)); }); for (let i = 0; i < 120 * W; i++) o.put(b[r.int(0, 59)], r.float() * W, 0.24 * Math.pow(r.float(), 1.6), { pan: r.range(-0.8, 0.8) }); o.put(by(filter(pair(() => pink(W, r)), 'bp', (t) => 1100 + 250 * w(t), 0.5), (t) => 0.8 + 0.2 * w(t + 0.3)), 0, 0.3); });
  add('drips', 'Dripping cave', 'Drop after drop, in the dark', 'water drop leak cave echo horror', [2, 6, 20], 'tone pitch space', { lufs: -24, push: -2 }, (o, k, r) => { const spots = batch(3, () => ({ f: r.range(700, 1500) * k.tune, pan: r.range(-0.8, 0.8), gap: r.range(0.8, 2.2) })); for (const s of spots) for (let t = r.float() * s.gap; t < k.sec - 0.3; t += s.gap * r.range(0.85, 1.15)) { const g = r.range(0.5, 1); o.put(puff(r, 2500, 9000, 0.0015), t, 0.12 * g, { pan: s.pan, wet: 0.5 }); o.put(bubble(s.f * r.range(0.94, 1.08), r.range(0.016, 0.03), r.range(0.25, 0.6)), t + 0.012, 0.6 * g, { pan: s.pan, wet: 1 }); } o.room(3.6, { dark: 0.4, lo: 300, g: 0.8 }); });

  // ================================================================== rooms
  group('room', 'Rooms & background');
  const AIRY = { loop: true, lufs: -30, push: -6 };
  /** Steady humming parts that fit the length exactly: [Hz, level]... */
  const hum = (k, r, T, list) => as('hum', pair(() => { const l = list.map(([f, g]) => [k.fit(f), g, r.float() * TAU]); return make(T, (t) => { let x = 0; for (const [f, g, p] of l) x += g * Math.sin(TAU * f * t + p); return x; }); }));
  add('quiet', 'Quiet room', 'Silence that doesn’t sound switched off. Loops', 'room tone background podcast fill noise', [5, 10, 30], 'tone', AIRY, (o, k, r) => { const W = k.sec * 1.25, w = wander(r, 0.5, W + 1); o.put(by(filter(filter(pair(() => pink(W, r)), 'hp', 90), 'lp', r.range(500, 900)), (t) => 0.9 + 0.1 * w(t)), 0, 1); o.put(filter(pair(() => pink(W, r)), 'hp', 2500), 0, 0.1); o.put(hum(k, r, k.sec, [[100, 0.03], [200, 0.012], [300, 0.008]]), 0, 1, { held: true }); });
  add('fan', 'Fan', 'Air conditioning, a steady breeze. Loops', 'air conditioner ventilation sleep white noise hum', [4, 10, 30], 'bass tone pitch', Object.assign({}, AIRY, { lufs: -26 }), (o, k, r) => { const T = k.sec, W = T * 1.25, hz = k.fit(r.range(11, 19)), f = r.range(105, 135) * k.tune; o.put(by(filter(filter(pair(() => pink(W, r)), 'hp', 110), 'lp', 1500), (t) => 0.86 + 0.14 * Math.sin(TAU * hz * t)), 0, 1); o.put(filter(pair(() => pink(W, r)), 'bp', 2600, 0.6), 0, 0.3); o.put(hum(k, r, T, [[f, 0.12], [f * 2, 0.06], [f * 3.01, 0.025], [f * 4, 0.02]]), 0, 1, { held: true }); o.bass(tone(T, k.fit(f / 2), one, 1.4, true), 0, 0.07); });
  add('cabin', 'Airplane cabin', 'Somewhere above the clouds. Loops', 'plane flight travel jet interior', [5, 12, 30], 'bass tone', Object.assign({}, AIRY, { lufs: -24 }), (o, k, r) => { const T = k.sec, W = T * 1.25, w = wander(r, 0.4, W + 1), f = r.range(88, 112); o.put(by(filter(filter(pair(() => pink(W, r)), 'hp', 120), 'lp', 750), (t) => 0.93 + 0.07 * w(t)), 0, 1.2); o.put(filter(pair(() => pink(W, r)), 'bp', 1800, 0.4), 0, 0.35); o.put(hum(k, r, T, [[f * 2, 0.09], [f * 3, 0.05], [f * 5.02, 0.02]]), 0, 1, { held: true }); o.bass(tone(T, k.fit(f / 2), one, 1.8, true), 0, 0.3); });
  add('city', 'City, far away', 'Traffic through a closed window. Loops', 'traffic cars street urban outside', [8, 14, 30], 'bass tone', Object.assign({}, AIRY, { lufs: -26 }), (o, k, r) => { const T = k.sec, W = T * 1.25; o.put(filter(filter(pair(() => pink(W, r)), 'hp', 110), 'lp', 420), 0, 0.8); for (let t = -1; t < T; t += r.range(1.4, 3.4)) { const long = r.range(2.8, 5), at = Math.max(0, t), side = r.pick([-0.8, 0.8]); o.put(rush(r, long, { lo: 130, hi: r.range(420, 900), at: 0.5, q: 0.5, up: 1.8, down: 1.6, shake: 0.1, hz: 5, pan: [-side, side] }), at, r.range(0.3, 0.9), { held: true }); } o.bass(tone(T, k.fit(47), (t) => 0.7 + 0.2 * Math.cos((TAU * 2 * t) / T), 1.6, true), 0, 0.22); });
  add('machine', 'Machine hum', 'Servers in a basement. Loops', 'computer server electric industrial factory', [4, 10, 30], 'bass tone pitch grit', Object.assign({}, AIRY, { lufs: -25 }), (o, k, r) => { const T = k.sec, W = T * 1.25, f = r.pick([50, 60]) * k.tune; o.bass(tone(T, k.fit(f), one, k.hot(1.9), true), 0, 0.45); o.put(hum(k, r, T, [2, 3, 4, 5, 6, 8, 10, 12, 16].map((n) => [f * n, (0.28 / Math.pow(n, 0.9)) * r.range(0.4, 1.3)])), 0, 1, { held: true }); o.put(filter(pair(() => pink(W, r)), 'bp', 1400, 0.5), 0, 0.5); o.put(filter(pair(() => pink(W, r)), 'hp', 5000), 0, 0.12); });
  add('vinyl', 'Record crackle', 'Dust on an old record. Loops', 'vinyl lofi retro needle turntable warm', [4, 8, 30], 'tone', Object.assign({}, AIRY, { lufs: -30, push: -3 }), (o, k, r) => { const T = k.sec, W = T * 1.25, c = drops(r, 40, 1200, 7500); o.put(filter(filter(pair(() => pink(W, r)), 'hp', 900), 'lp', 6500), 0, 0.12); for (let i = 0; i < 26 * W; i++) o.put(c[r.int(0, 39)], r.float() * W, 0.8 * Math.pow(r.float(), 5) + 0.03, { pan: r.range(-0.7, 0.7), as: 'crackle' }); const turn = T / Math.max(1, Math.round(T / 1.8)), marks = batch(3, () => [r.float() * turn, r.range(0.3, 0.8), r.int(0, 39)]); for (let t = 0; t < T - 0.01; t += turn) for (const [d, g, i] of marks) o.put(c[i], t + d, g, { held: true, pan: 0.1, as: 'crackle' }); });
  add('projector', 'Film projector', 'Home movies from long ago. Loops', 'old cinema retro reel vintage camera', [3, 8, 30], 'tone pitch', Object.assign({}, AIRY, { lufs: -25, push: -3 }), (o, k, r) => { const T = k.sec, W = T * 1.25, n = Math.round(T * r.range(16, 19)), u = T / n, t = k.tune, a = batch(3, () => sum([ring([[720 * t, 1, 0.014], [1650 * t, 0.8, 0.011], [3300 * t, 0.6, 0.008]], r), 0.4], [puff(r, 900, 6500, 0.0022)[0], 0.5])), b = sum([ring([[430 * t, 1, 0.018], [1100 * t, 0.6, 0.012]], r), 0.4], [puff(r, 600, 4000, 0.003)[0], 0.4]); for (let i = 0; i < n; i++) { o.put(a[i % 3], i * u, 0.5 * (i % 4 ? 0.85 : 1), { held: true, pan: -0.1 }); o.put(b, i * u + u * 0.48, 0.36, { held: true, pan: 0.12 }); } o.put(hum(k, r, T, [[110 * t, 0.05], [220 * t, 0.03], [330 * t, 0.015]]), 0, 1, { held: true }); o.put(filter(pair(() => pink(W, r)), 'bp', 1900, 0.6), 0, 0.2); });
  add('under', 'Underwater', 'Everything is far away. Loops', 'dive sea deep muffled bubbles pool', [4, 10, 30], 'bass tone pitch', Object.assign({}, AIRY, { lufs: -24 }), (o, k, r) => { const T = k.sec, W = T * 1.25, w = wander(r, 0.6, W + 1); o.put(by(steep(filter(pair(() => pink(W, r)), 'hp', 105), 'lp', 380), (t) => 0.8 + 0.2 * w(t)), 0, 1.4); for (let t = 0; t < T - 0.8; t += r.range(0.8, 2.8)) { const n = r.int(3, 12), pan = r.range(-0.6, 0.6); for (let i = 0; i < n; i++) o.put(filter(bubble(r.range(190, 620) * k.tune, r.range(0.012, 0.035), r.range(0.3, 1)), 'lp', 900), t + i * r.range(0.03, 0.09), 0.18 * r.range(0.3, 1), { pan: pan + r.range(-0.2, 0.2), held: true }); } o.bass(tone(T, k.fit(k.low(42, 52)), (t) => 0.8 + 0.15 * Math.cos((TAU * 2 * t) / T), 1.5, true), 0, 0.35); });
  add('ship', 'Spaceship hum', 'Deep space, engines on. Loops', 'scifi engine drone ambient bridge star', [5, 12, 30], 'bass tone pitch grit', Object.assign({}, AIRY, { lufs: -22 }), (o, k, r) => { const T = k.sec, W = T * 1.25, f = k.fit(k.low(41, 52)), n = 1 + Math.round(T / 8), a = r.float() * TAU, w = wander(r, 0.35, W + 1); o.bass(tone(T, f, (t) => 0.85 + 0.12 * Math.cos((TAU * n * t) / T + a), k.hot(1.8), true), 0, 0.8); o.put(hum(k, r, T, [[f * 2, 0.2], [f * 3, 0.13], [f * 4.02, 0.08], [f * 6, 0.05], [f * 8.03, 0.03], [f * 12, 0.012]]), 0, 1, { held: true }); o.put(by(filter(pair(() => pink(W, r)), 'bp', (t) => (520 + 200 * w(t)) * k.tune, 0.8), (t) => 0.7 + 0.3 * w(t + 0.5)), 0, 0.5); o.put(filter(pair(() => pink(W, r)), 'bp', 3200, 0.8), 0, 0.07); });
  Object.assign(kit, { midi, dies, on, carry, batch, one, minor, chime, press, key, breath, stretchTo, group, add }); // fx-more.js goes on from here
  }
  window.MG.fxCode.push(recipes);
  recipes(window.MG);
})();
