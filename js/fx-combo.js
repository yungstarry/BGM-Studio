/* Sound effects, the recipes, third part: grains together with something else. A boom that comes out of splinters, a whoosh made
   of glass, a choir that breaks. The grains do what grains do, and one solid sound under them says where the moment is.
   Written like fx-more.js, whose helpers it uses. */
(function () {
  function recipes(MG) {
  'use strict';
  const { kit } = MG.fx;
  const { as, SR, TAU, N, clamp, mix, smooth, mtof, pair, by, pink, white, wander, filter, steep, push, crush, tone, saws, sine, ring, body, plate, puff, rush, bubble, play, thump, on, minor, chime, press, stretchTo, group, add, ALL, SOFT, DRUMS, ORCH, near, sweep, grains, chord, music, wreck, wall, rushIn, what } = kit;
  const HIT = { lufs: -12, push: 1.5 }, GO = { lufs: -14, push: 1 }, BED = { loop: true, lufs: -22, push: -1 };

  // ------------------------------------------------------------------ tools
  /** Splinters that come together: few and quiet at first, a dense stream at the end. */
  const gather = (r, src, T, { steps = [0, 0, 12, 7, 24], from = 8, to = 300, pitch = 0, sharp = false, up = 1.7, size = [0.08, 0.02], back = 0.5 } = {}) =>
    by(grains(r, src, T, { rate: (p) => mix(from, to, p * p), size: (p) => mix(size[0], size[1], p), from: 0.35, stray: 0.3, steps, pitch: (p) => pitch * Math.pow(p, 1.4), back, sharp, wide: (p) => mix(1, 0.3, p * p) }), (t) => (0.05 + 0.95 * Math.pow(t / T, up)) * on(-1, T, 0.005)(t));
  /** And that fly apart: thick at first, then single ones, to both sides. */
  const scatter = (r, src, T, { steps = [-12, 0, 0, 7, 12, 19], from = 420, to = 10, size = [0.016, 0.06], pitch = 0, spread = 1.2, sharp = true, down = 1.8 } = {}) =>
    as('splint', grains(r, src, T, { rate: (p) => mix(from, to, Math.pow(p, 0.35)), size: (p) => mix(size[0], size[1], p), from: 0.15, stray: 0.14, steps, spread, pitch: (p) => pitch * p, wide: (p) => Math.min(1, 0.3 + 3 * p), sharp, env: (p) => Math.pow(1 - p, down) }));
  /** Fine dry dust. */
  const dust = (r, T, a, b, env, size = 0.006) => by(as('bits', grains(r, pair(() => white(0.5, r)), T, { rate: (p) => mix(a, b, p), size, from: 0.5, stray: 0.5, sharp: true, wide: 1 })), env);
  /** Something of metal to cut up. */
  const iron = (o, r, hz, sec = 1.2) => { const y = o.rec(r.pick(['anvil', 'brake', 'gong']), { rate: r.range(0.45, 0.9), hp: 170 }); return pair((c) => { const x = ring(plate(r, hz * (c ? 1.008 : 1), sec, 22), r, sec); for (let i = 0; i < x.length && i < y[c].length; i++) x[i] = x[i] * 0.4 + y[c][i] * 0.6; return x; }); };
  const lay = (x, y, at, g) => y.forEach((d, c) => { const a = Math.max(0, Math.round(at * SR)); for (let i = 0; i < d.length && a + i < x[c].length; i++) x[c][a + i] += d[i] * g; });

  // ================================================================== hits
  group('combo', 'Granular combo', 'fall');
  add('cboom', 'Grain boom', 'Splinters pull together, then it lands', 'granular combo grain boom impact trailer hit build cinematic', [0.8, 2.6, 8], ALL, Object.assign({}, HIT, { top: 5 }, DRUMS), (o, k, r) => {
    const T = Math.min(2.4, k.sec * r.range(0.26, 0.36)), L = k.len, m = k.note(55), src = chord(r, m, [0, 7, 12, 12 + minor(k, r)], what(r)), f = k.low(38, 48);
    o.put(gather(r, src, T, { pitch: r.pick([0, 7, 12]), sharp: r.chance(0.4) }), 0, 0.75, { wet: 0.35 }); o.put(dust(r, T, 20, 420, (t) => Math.pow(t / T, 2.4) * on(-1, T, 0.005)(t)), 0, 0.35, { wet: 0.2, as: 'bits' });
    thump(o, T, f, { hold: 0.16 * L, fade: 0.42 * L, drive: 1.9 }); o.put(o.rec(r.pick(['giant', 'gran']), { rate: r.range(0.6, 0.85), hp: 95 }), T, 0.85, { wet: 0.8 }); o.snap(puff(r, 800, 8500, 0.009), T, 0.6, { wet: 0.4 });
    o.put(scatter(r, src, Math.min(3, 1.5 * L), { pitch: -5 }), T, 1.1, { wet: 0.7 }); o.room(2.8 * L, { dark: 0.55, lo: 210, g: 0.5 }); o.lead = T;
  });
  add('ciron', 'Iron filings', 'An anvil that crumbles as it rings', 'granular combo metal grain anvil hit debris crumble sparks industrial', [0.6, 2, 7], ALL, Object.assign({}, HIT, { top: 2 }, DRUMS), (o, k, r) => {
    const L = k.len, T = k.sec, src = iron(o, r, r.range(240, 420) * k.tune), f = k.low(43, 54), fall = r.pick([-12, -7, 5]);
    o.put(src.map((d) => play(d, 1)), 0, 0.75, { wet: 0.5 }); thump(o, 0, f, { hold: 0.07 * L, fade: 0.2 * L, drive: 2.1 }); o.snap(puff(r, 1400, 11000, 0.005), 0, 0.7, { wet: 0.4 });
    o.put(scatter(r, src, T, { steps: [0, 0, 5, 12, 17], from: 260, to: 16, size: [0.02, 0.05], pitch: fall, spread: 3, down: 1.2 }), 0.02, 1.6, { wet: 0.6 });
    o.put(dust(r, T * 0.9, 420, 24, (t) => Math.pow(Math.max(0, 1 - t / (T * 0.9)), 1.6), 0.004), 0.03, 0.5, { wet: 0.4 }); o.room(1.9 * L, { dark: 0.25, lo: 300, hi: 10500, g: 0.45 });
  });
  add('cdust', 'Bass and dust', 'A solid 808 with sparks on top', 'granular combo bass 808 sub grain drop trap deep particles', [0.6, 1.9, 6], ALL, Object.assign({}, HIT, { top: 9 }, DRUMS), (o, k, r) => {
    const L = k.len, T = k.sec, m = k.note(67), src = chord(r, m, [0, 7, 12], r.pick(['tine', 'glass', 'saw']), 1), f = k.low(40, 51);
    thump(o, 0, f, { hold: 0.34 * L, fade: 0.3 * L, drive: 2.5, knock: 0.9 }); o.put(o.rec('kick', { rate: r.range(0.8, 1), hp: 130 }), 0, 0.6, { wet: 0.2 }); o.snap(puff(r, 1100, 9000, 0.005), 0, 0.5, { wet: 0.3 });
    o.put(scatter(r, src, T, { from: 150, to: 9, size: [0.03, 0.05], steps: [0, 12, 12, 19, 24], down: 1.1, pitch: r.pick([0, 12, -12]) }), 0.03, 1.1, { wet: 0.6 }); o.put(dust(r, T, 160, 14, (t) => Math.pow(1 - t / T, 1.4), 0.005), 0.02, 0.35, { wet: 0.3 }); o.room(1.5 * L, { dark: 0.25, lo: 380, hi: 11000, g: 0.4 });
  });
  add('cbraam', 'Shredded braam', 'The big horn, torn to strips', 'granular combo braam horn brass trailer inception torn gritty', [1.2, 3, 8], ALL, Object.assign({}, HIT, { top: 5 }, DRUMS), (o, k, r) => {
    const T = k.sec, m = k.note(38), f = k.low(41, 52), hz = r.range(9, 17), src = pair((c) => push(filter(saws(1.6, mtof(m + 12), [-14, -5, 6, c ? 12 : 17], r), 'lp', (t) => 700 + 2600 * Math.exp(-t / 0.5)), 1.8)), e = (t) => Math.min(1, t / 0.02) * Math.pow(Math.max(0, 1 - t / T), 0.8);
    o.put(by(steep(push(pair((c) => filter(saws(T, mtof(m), [-12, 0, c ? 9 : 14], r), 'lp', (t) => 260 + 2400 * Math.exp((-3 * t) / T))), 2.2), 'hp', 105), e), 0, 0.42, { wet: 0.4 });
    o.put(by(grains(r, src, T, { rate: (p) => mix(60, hz, Math.pow(p, 0.6)), size: (p) => mix(0.03, 0.075, p), from: (p) => 0.1 + 0.5 * p, stray: 0.05, steps: [0, 0, 7, 12, 12 + minor(k, r)], pitch: (p) => -r.pick([0, 0, 2]) * p, wide: (p) => mix(0.3, 1, p), sharp: true }), e), 0, 1.5, { wet: 0.5 });
    thump(o, 0, f, { hold: 0.1, fade: 0.25, g: 0.8 }); o.bass(tone(T, f, (t) => 0.75 * e(t), k.hot(2.2)), 0, 0.7); o.snap(puff(r, 500, 6000, 0.01), 0, 0.5, { wet: 0.5 }); o.room(3, { dark: 0.5, lo: 200, g: 0.5 });
  });
  add('cstrings', 'Strings to dust', 'One blow of the orchestra, and it falls apart', 'granular combo orchestra strings stab hit dissolve classical dramatic', [0.9, 3, 9], ALL, Object.assign({}, HIT, ORCH), (o, k, r) => {
    const T = k.sec, m = k.note(55), t3 = minor(k, r), hit = pair(() => new Float32Array(N(1.1))); for (const s of [-12, 0, 7, 12, 12 + t3, 19]) lay(hit, o.rec(s % 12 ? 'stac' : 'spic', { note: m + s, hp: 120 }), 0, 0.42);
    o.put(hit.map((d) => d.slice()), 0, 1, { wet: 0.6, as: 'strings' }); wall(o, k, r, 0, { g: 0.7, f: k.low(42, 53), hold: 0.07, fade: 0.18, body: 'gran' });
    o.put(grains(r, hit, T - 0.06, { rate: (p) => mix(90, 12, Math.pow(p, 0.6)), size: (p) => mix(0.1, 0.045, p), from: (p) => 0.12 + 0.25 * p, stray: (p) => mix(0.03, 0.2, p), steps: [0, 0, 0, 12, 12, 24], spread: (p) => 0.1 + 1.4 * p, wide: (p) => mix(0.4, 1, p), env: (p) => smooth(p * 12) * Math.pow(1 - p, 0.9) }), 0.06, 1.9, { wet: 0.9 });
    o.put(dust(r, T, 10, 60, near(T, 0.5, 1, 1.2), 0.005), 0, 0.18, { wet: 0.6 }); o.room(3.4, { dark: 0.4, lo: 230, g: 0.6 });
  });
  add('cfreeze', 'Hit, freeze, hit', 'It stops in the air, and lands again', 'granular combo freeze impact double hit slow motion time stop action', [1, 2.6, 8], ALL, Object.assign({}, HIT, { top: 5 }, ORCH), (o, k, r) => {
    const T = k.sec * 0.62, src = wreck(o, k, r), glass = chord(r, k.note(67), [0, 7, 12], r.pick(['glass', 'voice']), 1.2), f = k.low(41, 52), cut = on(-1, T, 0.006);
    wall(o, k, r, 0, { g: 0.85, f, hold: 0.06, fade: 0.14 }); o.put(src.map((d) => by(d.slice(), (t) => Math.exp(-t / 0.16))), 0, 0.7, { wet: 0.4, as: 'hit' });
    o.put(by(grains(r, src, T - 0.04, { rate: 74, size: 0.08, from: 0.09, stray: 0.03, wide: (p) => mix(0.3, 1, p), pitch: (p) => mix(0, r.pick([-5, 7, 12]), p * p) }), (t) => smooth(t / 0.1) * mix(0.75, 1, t / T) * cut(t + 0.04)), 0.04, 1, { wet: 0.3, as: 'hit' }); o.put(gather(r, glass, T, { from: 14, to: 90, steps: [0, 12, 19, 24] }), 0, 0.6, { wet: 0.5 });
    o.bass(tone(T - 0.05, f, (t) => 0.35 * smooth(t / 0.2) * on(-1, T - 0.05, 0.04)(t), 1.6), 0.05, 0.6); wall(o, k, r, T, { g: 1.1, f, hold: 0.12, fade: 0.26, body: 'giant' }); o.put(scatter(r, src, 1.1 * k.len, { from: 200, to: 8, size: [0.03, 0.05], steps: [0, 5, 12] }), T, 0.9, { wet: 0.6 }); o.room(2.1 * k.len, { dark: 0.45, lo: 230, g: 0.45 }); o.beat(0); o.beat(T); o.lead = T;
  });
  add('cdrop', 'Stutter and drop', 'It jams, faster and faster, then the bass', 'granular combo stutter roll glitch drop 808 edm trap build edit', [0.8, 2.2, 7], ALL, Object.assign({}, HIT, { top: 4 }, ORCH), (o, k, r) => {
    const T = k.sec * 0.5, L = k.len, src = r.chance(0.5) ? music(o, k, r) : chord(r, k.note(60), [0, 7, 12, 12 + minor(k, r)], what(r)), at = r.range(0.05, 0.6), f = k.low(42, 53), up = r.pick([0, 7, 12]), hole = Math.min(0.09, T * 0.12), run = T - hole;
    o.put(by(grains(r, src, run, { rate: (p) => mix(9, 46, p * p), size: (p) => mix(0.095, 0.02, p), from: at, stray: 0, pitch: (p) => up * p * p, even: true, sharp: true, wide: 0, pan: (p) => 0.5 * Math.sin(p * 18) }), (t) => mix(0.55, 1, t / run) * on(-1, run, 0.004)(t)), 0, 1.5, { wet: 0.15 }); o.put(dust(r, run, 10, 260, (t) => Math.pow(t / run, 2) * on(-1, run, 0.004)(t)), 0, 0.4);
    thump(o, T, f, { hold: 0.28 * L, fade: 0.26 * L, drive: 2.5, knock: 0.9 }); o.put(o.rec('kick', { rate: 0.85, hp: 120 }), T, 0.7, { wet: 0.3 }); o.snap(puff(r, 900, 9500, 0.007), T, 0.7, { wet: 0.4 }); o.put(scatter(r, src, 0.9 * L, { from: 240, to: 10, steps: [0, 12] }), T, 0.9, { wet: 0.5 }); o.room(1.4 * L, { dark: 0.3, lo: 320, g: 0.4 }); o.lead = T;
  });

  // ================================================================== moves
  add('cwhoosh', 'Grain whoosh', 'A swarm of splinters flies past', 'granular combo whoosh transition swipe pass by particles sand', [0.35, 1.1, 4], ALL.replace('punch ', ''), Object.assign({ move: 'across' }, GO), (o, k, r) => {
    const T = k.sec, at = r.range(0.46, 0.6), side = r.pick([-1, 1]), t = k.tune, m = k.note(69), src = chord(r, m, [0, 7, 12], r.pick(['glass', 'tine', 'saw', 'voice']), 1), e = near(T, at, 1.7, 1.5), pan = (p) => side * mix(-1, 1, smooth(p));
    o.put(rush(r, T, { lo: 380 * t, hi: 5200 * t, at, pan: [-side, side], shared: 0.6 }), 0, 0.75, { wet: 0.3 });
    o.put(grains(r, src, T, { rate: (p) => mix(30, 260, e(p * T)), size: (p) => mix(0.05, 0.02, e(p * T)), from: 0.25, stray: 0.2, steps: [0, 0, 12, 24], pitch: (p) => mix(5, -7, p), wide: 0.35, pan, sharp: true, env: (p) => e(p * T) }), 0, 1.7, { wet: 0.5 });
    o.put(grains(r, pair(() => white(0.5, r)), T, { rate: (p) => mix(40, 520, e(p * T)), size: 0.006, from: 0.5, stray: 0.5, wide: 0.4, pan, sharp: true, env: (p) => e(p * T) }), 0, 0.7, { wet: 0.2 }); o.bass(tone(T, k.low(48, 60), (s) => Math.pow(e(s), 2.4), 1.7), 0, 0.3); o.room(1.3 * k.len, { dark: 0.3, lo: 320, g: 0.4 }); o.beat(T * at); o.lead = T * at;
  });
  add('czoom', 'Grain zoom', 'Everything is sucked in, then it hits', 'granular combo zoom in punch particles suck camera fast impact', [0.4, 1, 3.5], ALL, Object.assign({ move: 'zin' }, HIT, DRUMS), (o, k, r) => {
    const T = Math.min(1.4, k.sec * r.range(0.4, 0.5)), m = k.note(62), src = chord(r, m, [0, 7, 12], what(r), 1.2), up = r.pick([7, 12, 19]); rushIn(o, k, r, T, 0.6); o.put(gather(r, src, T, { from: 30, to: 420, pitch: up, up: 2, size: [0.05, 0.014], back: 0.8 }), 0, 0.95, { wet: 0.25 });
    wall(o, k, r, T, { g: 0.95 }); o.put(scatter(r, src, 0.7 * k.len, { from: 380, to: 12 }), T, 0.9, { wet: 0.6 }); o.room(1 * k.len, { dark: 0.35, lo: 280, g: 0.4 }); o.beat(T); o.lead = T;
  });
  add('cout', 'Burst out', 'The picture jumps back through the splinters', 'granular combo zoom out reveal burst explode wide', [0.4, 1.3, 5], ALL, Object.assign({ move: 'zout' }, HIT, DRUMS), (o, k, r) => {
    const T = k.sec, m = k.note(64), t = k.tune, src = chord(r, m, [0, 7, 12, 19], what(r), 1.2), e = (s) => Math.min(1, s / 0.004) * Math.pow(Math.max(0, 1 - s / T), 1.5); wall(o, k, r, 0, { g: 0.9 });
    o.put(scatter(r, src, T, { from: 520, to: 14, pitch: r.pick([-12, -19]), size: [0.02, 0.09], down: 1.4 }), 0, 1.5, { wet: 0.6 }); o.put(sweep(r, T, { a: 8000 * t, b: 320 * t, q: 0.9, env: e, bend: 0.6, shared: 0.05 }), 0, 0.65, { wet: 0.4 }); o.room(1.7 * k.len, { dark: 0.35, lo: 280, g: 0.5 }); o.beat(0);
  });
  add('cword', 'Out of dust', 'The word comes together from a thousand pieces', 'granular combo word text title logo form assemble particles appear', [0.5, 1.5, 5], ALL.replace('grit ', ''), Object.assign({ move: 'gather' }, GO, { lufs: -16 }), (o, k, r) => {
    const T = k.sec, L = T * 0.68, m = k.note(72), kind = r.pick(['glass', 'tine', 'voice']), src = chord(r, m, [0, 7, 12], kind, 1.2);
    o.put(gather(r, src, L, { from: 14, to: 240, up: 1.2, size: [0.05, 0.03], back: 0.7, steps: [-12, 0, 0, 12, 19] }), 0, 1, { wet: 0.5 }); o.put(dust(r, L, 60, 420, (t) => Math.pow(t / L, 1.3) * on(-1, L, 0.02)(t)), 0, 0.4, { wet: 0.2 }); o.put(sweep(r, L, { a: 700 * k.tune, b: 5200 * k.tune, q: 1, env: (t) => Math.pow(t / L, 2) * on(-1, L, 0.01)(t), shared: 0.6 }), 0, 0.4, { wet: 0.2 });
    for (const s of [0, 7, 12]) o.put(chime(r, m + s, 1 * k.len, kind === 'voice' ? 'glass' : kind), L, 0.3, { pan: (s - 6) / 12, wet: 0.7 }); o.snap(puff(r, 1200, 8000, 0.004), L, 0.4, { wet: 0.3 }); thump(o, L, k.low(48, 60), { hold: 0.03, fade: 0.09, g: 0.6 }); o.room(1.8 * k.len, { dark: 0.2, lo: 380, hi: 10000, g: 0.5 }); o.beat(L); o.lead = L;
  });
  add('cember', 'Embers', 'A flame goes by and leaves its sparks', 'granular combo fire whoosh sparks burn flame ash transition', [0.6, 1.8, 6], ALL.replace('punch ', ''), Object.assign({ move: 'across' }, GO), (o, k, r) => {
    const T = k.sec, side = r.pick([-1, 1]), at = r.range(0.3, 0.4), t = k.tune, e = near(T, at, 1.6, 2), w = wander(r, 16, T + 1), flame = pair(() => push(filter(pink(T, r), 'bp', (s) => (300 + 1500 * e(s)) * t, 0.6), 1.8));
    o.put(by(flame, (s) => e(s) * (0.72 + 0.28 * w(s))), 0, 0.8, { wet: 0.2, pan: side * 0.15 }); o.put(rush(r, T * 0.75, { lo: 260 * t, hi: 3200 * t, at: at / 0.75, pan: [-side, side], shake: 0.6, hz: 22, drive: 1.6 }), 0, 0.7, { wet: 0.25 });
    const pop = pair(() => { const x = new Float32Array(N(0.6)); for (let i = 0; i < 26; i++) { const a = N(r.range(0, 0.55)), h = r.range(0.2, 1), f = r.range(1200, 6800) * t; for (let j = 0; j < 260 && a + j < x.length; j++) x[a + j] += h * Math.sin((TAU * f * j) / SR) * Math.exp(-j / 38); } return x; });
    o.put(grains(r, pop, T, { rate: (p) => mix(14, 90, e(Math.min(T, p * T * 0.8))) * (1 - 0.6 * p) + 4, size: 0.05, from: 0.5, stray: 0.5, spread: 5, sharp: true, wide: 0.8, pan: (p) => side * mix(-0.4, 0.7, p), env: (p) => smooth(p * 6) * Math.pow(1 - p, 0.7) }), 0, 1.6, { wet: 0.5 }); o.bass(tone(T, k.low(44, 56), (s) => Math.pow(e(s), 2.2), 1.8), 0, 0.32); o.room(1.4 * k.len, { dark: 0.35, lo: 320, g: 0.4 }); o.beat(T * at); o.lead = T * at;
  });

  // ================================================================== builds
  add('cbuild', 'Build and burst', 'The whole way: it gathers, it breaks, it floats', 'granular combo riser build up drop burst full trailer transition', [2, 6, 16], ALL, Object.assign({}, HIT, { top: 1 }, DRUMS), (o, k, r) => {
    const T = k.sec * 0.6, R = k.sec - T, m = k.note(52), t3 = minor(k, r), kind = what(r), src = chord(r, m, [0, 7, 12, 12 + t3], kind), f = k.low(40, 50), cut = on(-1, T, 0.01), u = r.pick([12, 19, 24]);
    o.put(gather(r, src, T, { from: 7, to: 230, pitch: u, up: 1.5, size: [0.11, 0.022], back: 0.3, sharp: r.chance(0.4) }), 0, 0.85, { wet: 0.4 }); o.put(sweep(r, T, { a: 350 * k.tune, b: 8500 * k.tune, q: 1, env: (t) => Math.pow(t / T, 2.2) * cut(t), shared: 0.1 }), 0, 0.45, { wet: 0.3 }); o.bass(tone(T, f, (t) => Math.pow(t / T, 2) * cut(t), (t) => k.hot(1.3 + 1.6 * (t / T))), 0, 0.2);
    thump(o, T, f, { hold: 0.2, fade: 0.55, drive: 2 }); o.put(o.rec('gran', { rate: 0.7, hp: 95 }), T, 0.8, { wet: 0.8 }); o.snap(puff(r, 900, 9500, 0.009), T, 0.7, { wet: 0.5 }); o.put(scatter(r, src, R, { from: 300, to: 10, size: [0.03, 0.09], steps: [0, 12, 12, 19, 24] }), T, 1.2, { wet: 0.8 });
    o.put(by(grains(r, chord(r, m + 12, [0, 7, 14], kind), R, { rate: 44, size: 0.2, from: 0.4, stray: 0.25, steps: [0, 0, 12], back: 0.5, wide: 1 }), (t) => smooth(t / 0.4) * Math.pow(1 - t / R, 0.9)), T, 0.5, { wet: 0.9 }); o.room(3.4, { dark: 0.4, lo: 230, g: 0.55 }); o.lead = T;
  });
  add('cback', 'Backwards and hit', 'Time runs back, then it slams', 'granular combo reverse rewind suck impact slam transition backwards', [0.7, 2, 7], ALL, Object.assign({}, HIT, { top: 5 }, ORCH), (o, k, r) => {
    const T = k.sec * 0.55, L = k.len, src = r.chance(0.5) ? wreck(o, k, r) : music(o, k, r), e = (t) => Math.pow(t / T, 2) * on(-1, T, 0.004)(t), len = src[0].length / SR;
    o.put(by(src.map((d) => play(d.slice().reverse(), Math.max(0.35, len / T), { sec: T })), e), 0, 0.9, { wet: 0.15, as: 'hit' }); o.put(by(grains(r, src, T, { rate: (p) => mix(16, 90, p), size: 0.06, from: (p) => 1 - p, stray: 0.08, back: 1, pitch: (p) => mix(-5, 7, p), wide: (p) => mix(1, 0.2, p) }), e), 0, 1.1, { wet: 0.25 });
    o.put(sweep(r, T, { a: 420 * k.tune, b: 6800 * k.tune, q: 0.9, env: e }), 0, 0.45, { wet: 0.2 }); wall(o, k, r, T, { g: 1.1, f: k.low(42, 52), hold: 0.09, fade: 0.2, body: r.pick(['gran', 'giant']) }); o.put(scatter(r, src, 0.9 * L, { from: 240, to: 8, size: [0.03, 0.05], steps: [0, 7, 12] }), T, 0.7, { wet: 0.5 }); o.room(1.5 * L, { dark: 0.45, lo: 230, g: 0.45 }); o.lead = T;
  });
  add('cchoir', 'Choir breaks', 'Voices swell, and shatter like glass', 'granular combo choir voice swell shatter angelic glass dramatic', [1.2, 4, 12], 'bass punch ' + SOFT, Object.assign({}, GO, DRUMS), (o, k, r) => {
    const T = k.sec * 0.58, R = k.sec - T, m = k.note(60), t3 = minor(k, r), src = chord(r, m, [0, 7, 12, 12 + t3], 'voice'), cut = on(-1, T, 0.012), e = (t) => (0.08 + 0.92 * Math.pow(t / T, 1.4)) * cut(t);
    o.put(by(grains(r, src, T, { rate: 46, size: 0.18, from: 0.45, stray: 0.25, steps: [0, 0, 0, 12], back: 0.3, wide: (p) => mix(0.3, 1, p), pitch: (p) => r.pick([0, 0, 2]) * p * p }), e), 0, 1, { wet: 0.7 }); o.bass(tone(T, k.low(42, 53), (t) => Math.pow(e(t), 1.6), 1.7), 0, 0.35);
    const glass = pair(() => { const x = new Float32Array(N(1)); for (let i = 0; i < 40; i++) { const y = ring(body('glass', mtof(m + 24 + r.pick([0, 7, 12, 12 + t3, 19, 24])) * r.range(0.99, 1.01), r.range(0.06, 0.35), r, 0.02), r), a = N(0.85 * Math.pow(r.float(), 2)), g = r.range(0.2, 1); for (let j = 0; j < y.length && a + j < x.length; j++) x[a + j] += y[j] * g; } return x; });
    o.put(glass.map((d) => d.slice()), T, 0.55, { wet: 0.6, as: 'glass' }); o.snap(puff(r, 1800, 12000, 0.01), T, 0.6, { wet: 0.5 }); thump(o, T, k.low(44, 56), { hold: 0.05, fade: 0.16, g: 0.75 }); o.put(scatter(r, src, R, { from: 90, to: 8, size: [0.05, 0.12], sharp: false, pitch: -12, down: 1.3 }), T, 1.1, { wet: 0.9 }); o.put(scatter(r, glass, R, { from: 200, to: 8, steps: [0, 0, 7] }), T, 0.8, { wet: 0.7 }); o.room(3.4, { dark: 0.25, lo: 280, hi: 10500, g: 0.65 }); o.lead = T;
  });
  add('cclock', 'Time runs out', 'The ticking splits into more and more ticks', 'granular combo clock tick countdown tension suspense deadline build', [1.5, 5, 15], ALL, Object.assign({}, HIT, DRUMS), (o, k, r) => {
    const T = k.sec * 0.82, f = r.range(1500, 2300) * k.tune, tick = pair((c) => ring([[f * (c ? 1.004 : 1), 1, 0.03], [f * 2.31, 0.6, 0.02], [f * 0.42, 0.7, 0.045], [f * 4.1, 0.25, 0.01]], r, 0.12)), low = k.low(41, 51), cut = on(-1, T, 0.01);
    for (let t = 0, i = 0; t < T * 0.97; i++) { const p = t / T, g = mix(0.45, 0.9, p); o.put(tick.map((d) => play(d, i % 2 ? 1 : 0.84)), t, 0.6 * g, { pan: (i % 2 ? 0.3 : -0.3) * (1 - p), wet: 0.35, as: 'tick' }); if (i % 2 === 0) o.put(o.rec('giant', { rate: 0.7, hp: 95, sec: 0.4 }), t, 0.22 * g, { wet: 0.4 }); t += Math.max(0.045, mix(Math.min(0.5, T / 7), 0.05, Math.pow(p, 0.7))); }
    o.put(by(grains(r, tick, T, { rate: (p) => 3 + 190 * Math.pow(p, 3), size: 0.03, from: 0.1, stray: 0.1, steps: [0, 5, 12, -5], spread: (p) => 5 * p, wide: 1, sharp: true }), (t) => Math.pow(t / T, 1.5) * cut(t)), 0, 1, { wet: 0.4 }); o.bass(tone(T, low, (t) => Math.pow(t / T, 1.7) * cut(t), k.hot(1.7)), 0, 0.4);
    wall(o, k, r, T, { f: low, g: 1.1, hold: 0.1, fade: 0.24, body: 'giant' }); o.put(scatter(r, tick, 1.2, { from: 160, to: 8, size: [0.03, 0.05] }), T, 0.8, { wet: 0.6 }); o.room(1.8, { dark: 0.4, lo: 260, g: 0.4 }); o.lead = T;
  });
  add('cstorm', 'Glass storm', 'Shards circle you, closer, then burst', 'granular combo glass shards swirl tornado shatter magic danger', [1.2, 3.6, 10], ALL.replace('grit ', ''), Object.assign({}, GO, DRUMS), (o, k, r) => {
    const T = k.sec * 0.66, R = k.sec - T, src = chord(r, k.note(79), [0, 5, 7, 12, 14], 'glass', 1.2), turns = r.range(0.5, 0.9), side = r.pick([-1, 1]), cut = on(-1, T, 0.008), e = (t) => (0.1 + 0.9 * Math.pow(t / T, 1.5)) * cut(t), way = (p) => 2 * Math.PI * (turns * p * T + 0.8 * p * p);
    o.put(by(grains(r, src, T, { rate: (p) => mix(24, 210, p * p), size: (p) => mix(0.07, 0.022, p), from: 0.2, stray: 0.18, steps: [-12, 0, 0, 7, 12], spread: 0.6, wide: 0.25, pan: (p) => side * 0.95 * Math.sin(way(p)), sharp: true }), e), 0, 1.6, { wet: 0.5 }); o.put(by(sweep(r, T, { a: 500 * k.tune, b: 4200 * k.tune, q: 0.9, pan: (t) => side * 0.9 * Math.sin(way(t / T)), shake: 0.4, hz: 9 }), e), 0, 0.6, { wet: 0.3 }); o.bass(tone(T, k.low(42, 53), (t) => Math.pow(e(t), 1.8), 1.7), 0, 0.35);
    o.snap(puff(r, 1700, 12500, 0.012), T, 0.8, { wet: 0.5 }); thump(o, T, k.low(44, 55), { hold: 0.06, fade: 0.17, g: 0.9 }); o.put(scatter(r, src, R, { from: 460, to: 9, pitch: r.pick([0, -7]), steps: [-12, 0, 7, 12, 19] }), T, 1.4, { wet: 0.7 }); o.room(2.6, { dark: 0.15, lo: 380, hi: 12000, g: 0.55 }); o.lead = T;
  });
  add('cportal', 'Portal', 'The air tears open, and something hums inside', 'granular combo portal teleport magic scifi open gate swirl energy', [1, 3.2, 10], ALL, Object.assign({}, GO, { top: 4 }, DRUMS), (o, k, r) => {
    const T = k.sec, L = T * 0.4, m = k.note(57), f = k.low(42, 53), src = chord(r, m, [0, 7, 12, 14], r.pick(['voice', 'saw', 'glass'])), hz = r.range(3, 6), after = (t) => (t < L ? 0 : Math.min(1, (t - L) / 0.03) * Math.pow(1 - (t - L) / (T - L), 0.8)), e = (t) => (t < L ? Math.pow(t / L, 2) : 0);
    o.put(gather(r, src, L, { from: 20, to: 330, pitch: 12, up: 2 }), 0, 0.8, { wet: 0.4 }); o.put(sweep(r, L, { a: 5200 * k.tune, b: 380 * k.tune, q: 1.4, env: e, shake: 0.5, hz: 30 }), 0, 0.5, { wet: 0.3 }); thump(o, L, f, { hold: 0.06, fade: 0.14, g: 0.85 }); o.snap(puff(r, 700, 7000, 0.01), L, 0.5, { wet: 0.5 });
    o.put(by(grains(r, src, T, { rate: 95, size: 0.06, from: 0.4, stray: 0.2, steps: [0, 0, 7, 12], pitch: (p) => 0.8 * Math.sin(TAU * hz * 0.5 * p * T), wide: 0.3, pan: (p) => 0.9 * Math.sin(TAU * hz * 0.25 * p * T) }), (t) => after(t) * (0.7 + 0.3 * Math.sin(TAU * hz * t))), 0, 1.2, { wet: 0.6 }); o.put(by(filter(pair(() => pink(T, r)), 'bp', (t) => 900 + 600 * Math.sin(TAU * hz * 0.5 * t), 2.5), after), 0, 0.5, { wet: 0.5 }); o.bass(tone(T, f, after, k.hot(1.9)), 0, 0.5); o.room(2.6, { dark: 0.35, lo: 260, g: 0.5 }); o.lead = L;
  });

  // ================================================================== textures
  add('csignal', 'Broken signal', 'Digital errors, cut into grains', 'granular combo glitch digital error data corrupt cyber transition tv', [0.4, 1.2, 5], ALL, Object.assign({}, GO, ORCH), (o, k, r) => {
    const T = k.sec, t0 = k.tune, src = crush(r.chance(0.5) ? music(o, k, r) : chord(r, k.note(57), [0, 7, 12], 'saw'), r.int(4, 12), 6), n = clamp(Math.round(T * r.range(6, 9)), 3, 30); let t = 0;
    for (let i = 0; i < n && t < T - 0.02; i++) { const long = Math.min(T - t, (T / n) * r.range(0.5, 1.6)), way = r.int(0, 3), pan = r.range(-0.8, 0.8), g = r.range(0.6, 1);
      if (way < 2) o.put(by(grains(r, src, long, { rate: r.range(18, 95), size: r.range(0.008, 0.035), from: r.float(), stray: way ? 0.2 : 0, pitch: r.pick([-12, 0, 0, 7, 12, 24]), even: true, sharp: true, wide: 0.2 }), on(0, long, 0.002)), t, 1.5 * g, { pan, wet: 0.15 }); else if (way === 2) o.put(by(crush(pair(() => white(long * 0.5, r)), r.int(3, 26), 4), on(0, long * 0.5, 0.001)), t, 0.32 * g, { pan }); else o.put(by(sine(long * 0.6, mtof(k.note(r.pick([60, 72, 84]))), on(0, long * 0.6, 0.002), [r.pick([3.5, 7.1]), 2]), () => 1), t, 0.18 * g, { pan });
      if (i % 3 === 0) { thump(o, t, k.low(46, 58), { hold: 0.015, fade: 0.04, g: 0.7 * g }); o.snap(puff(r, 1500, 10000, 0.002), t, 0.5 * g, { pan }); } t += long * r.range(0.8, 1.15); }
    o.put(dust(r, T, 40, 90, on(0, T, 0.01), 0.004), 0, 0.3); o.room(0.7, { dark: 0.2, lo: 420, g: 0.25 });
  });
  add('cdrone', 'Living drone', 'A deep floor with grains crawling over it. Loops', 'granular combo drone ambient dark texture background tension bed', [4, 12, 40], 'bass tone pitch grit space', BED, (o, k, r) => {
    const T = k.sec, W = T * 1.25, m = k.note(45), src = chord(r, m, [0, 7, 12], r.pick(['voice', 'saw'])), hi = chord(r, m + 24, [0, 7, 14], r.pick(['glass', 'tine'])), f = k.fit(k.low(40, 52)), c = Math.max(1, Math.round(T / 7));
    o.bass(tone(T, f, (t) => 0.82 + 0.14 * Math.sin((TAU * c * t) / T), k.hot(1.6), true), 0, 0.6); o.put(grains(r, src, W, { rate: 26, size: 0.3, from: 0.4, stray: 0.3, steps: [0, 0, 0, 12, -12], back: 0.5, wide: 1 }), 0, 0.7, { wet: 0.7 }); o.put(grains(r, hi, W, { rate: 5, size: 0.07, from: 0.2, stray: 0.15, steps: [0, 0, 7, 12], wide: 1, sharp: true }), 0, 0.5, { wet: 1 }); o.put(dust(r, W, 14, 14, () => 1, 0.005), 0, 0.12, { wet: 0.3 }); o.room(3.6, { dark: 0.45, lo: 260, g: 0.55 });
  });
  add('cwater', 'Under the ice', 'Glass, drops and deep water. Loops', 'granular combo water ice ambient underwater calm mystery texture', [4, 12, 40], 'bass ' + SOFT, Object.assign({}, BED, { lufs: -23 }), (o, k, r) => {
    const T = k.sec, W = T * 1.25, m = k.note(69), glass = chord(r, m, [0, 7, 12, 14], 'glass'), drop = pair(() => { const x = new Float32Array(N(0.9)); for (let i = 0; i < 9; i++) { const y = bubble(r.range(420, 1100) * k.tune, r.range(0.018, 0.04), r.range(0.2, 0.7)), a = N(r.range(0, 0.6)); for (let j = 0; j < y.length && a + j < x.length; j++) x[a + j] += y[j]; } return x; }), f = k.fit(k.low(41, 53)), c = Math.max(1, Math.round(T / 8));
    o.put(grains(r, glass, W, { rate: 18, size: 0.34, from: 0.35, stray: 0.25, steps: [-12, 0, 0, 7], back: 0.6, wide: 1 }), 0, 0.65, { wet: 1 }); o.put(grains(r, drop, W, { rate: 3.2, size: 0.16, from: 0.4, stray: 0.4, pitch: -5, spread: 7, wide: 0.9 }), 0, 0.8, { wet: 0.8, as: 'water' }); o.put(filter(pair(() => pink(W, r)), 'lp', 420 * k.tune), 0, 0.35, { wet: 0.2 }); o.bass(tone(T, f, (t) => 0.7 + 0.2 * Math.sin((TAU * c * t) / T), 1.4, true), 0, 0.4); o.room(4, { dark: 0.4, lo: 280, g: 0.65 });
  });
  }
  window.MG.fxCode.push(recipes);
  recipes(window.MG);
})();
