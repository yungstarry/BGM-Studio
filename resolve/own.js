/* The user's own sounds, on the page's side: every whoosh, riser, boom, fall and glitch from a folder of theirs becomes an effect
   like the ones BGM Studio makes. The name of a file only says what it could be. Here each one is listened to once: where it
   starts, the moment it lands on, and whether it really does what its name says. The host (library.js) remembers that. It runs
   right after fx-song.js, so that songs and stacks with such sounds on them are known before the first one is opened. */
(function () {
  'use strict';
  const api = window.bgmResolve; if (!api) return;
  const MG = window.MG, FX = MG.fx, { SR, KINDS } = FX, V = 2, LONG = 30, HOP = 220;
  /** What the sorts are called, and how loud each is made (LUFS; a boom is as loud as an effect can be). */
  const SORTS = { whoosh: ['Whoosh', 'Whooshes', -15], riser: ['Riser', 'Risers', -14], boom: ['Boom', 'Booms and hits'], fall: ['Fall', 'Falls', -14], glitch: ['Glitch', 'Glitches', -18] };
  const cent = (x) => Math.round(x * 1000) / 1000, clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ------------------------------------------------------------------ listening to one
  /** The power of a sound by frequency: a short piece of it (4096 values from `at`), added to `sum`. */
  const TURN = 4096, BITS = 12, WIN = Float32Array.from({ length: TURN }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / TURN)), COS = Float32Array.from({ length: TURN / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / TURN)), SIN = Float32Array.from({ length: TURN / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / TURN));
  function power(x, at, sum) {
    const re = new Float32Array(TURN), im = new Float32Array(TURN); for (let i = 0; i < TURN; i++) { let j = 0; for (let b = 0, k = i; b < BITS; b++, k >>= 1) j = (j << 1) | (k & 1); re[j] = (x[at + i] || 0) * WIN[i]; }
    for (let n = 2; n <= TURN; n *= 2) { const h = n / 2, s = TURN / n; for (let a = 0; a < TURN; a += n) for (let i = 0; i < h; i++) { const c = COS[i * s], d = -SIN[i * s], p = a + i, q = p + h, u = re[q] * c - im[q] * d, v = re[q] * d + im[q] * c; re[q] = re[p] - u; im[q] = im[p] - v; re[p] += u; im[p] += v; } }
    for (let i = 0; i < TURN / 2; i++) sum[i] += re[i] * re[i] + im[i] * im[i];
  }
  /** How much of its middle is a ringing tone (0 to 1): spikes that stand far above what lies around them. */
  function ringing(x, from, to) {
    const sum = new Float32Array(TURN / 2); let n = 0; for (let at = from; n < 10 && (at + TURN < to || !n); at += TURN / 2) { power(x, at, sum); n++; }
    const a = Math.round((280 * TURN) / SR), b = Math.round((6500 * TURN) / SR); let all = 0, loud = 0; const spike = new Uint8Array(b + 3);
    for (let i = a; i < b; i++) { all += sum[i]; const near = []; for (let j = Math.max(4, i - 18); j <= i + 18; j += 2) near.push(sum[j]); near.sort((p, q) => p - q); if (sum[i] > near[near.length >> 1] * 22) for (let j = i - 1; j <= i + 1; j++) spike[j] = 1; }
    for (let i = a; i < b; i++) if (spike[i]) loud += sum[i]; return all > 0 ? loud / all : 0;
  }
  /** Its lows, middle and highs in 48 steps, as text: the same sound in another file, or saved another way, gives the same. */
  function rough(L, R, from, to) {
    const n = to - from, a = 1 - Math.exp((-2 * Math.PI * 140) / SR), b = 1 - Math.exp((-2 * Math.PI * 1800) / SR), out = [0, 1, 2].map(() => new Float32Array(48)); let p = 0, q = 0, s = 0, most = 1e-6;
    for (let i = 0; i < n; i++) { const v = (L[from + i] + R[from + i]) / 2, c = Math.min(47, Math.floor((i / n) * 48)); p += a * (v - p); q += a * (p - q); s += b * (v - s); out[0][c] = Math.max(out[0][c], Math.abs(q)); out[1][c] = Math.max(out[1][c], Math.abs(s - p)); out[2][c] = Math.max(out[2][c], Math.abs(v - s) * 1.6); }
    for (const d of out) for (const v of d) most = Math.max(most, v); return out.map((d) => Array.from(d, (v) => Math.round(Math.sqrt(v / most) * 35).toString(36)).join('')).join(' ');
  }
  /** Listens to a sound. ch: its channels at 44,100 a second. sorts: what it could be, the likeliest first. weak: its name doesn't say so for certain, so it has to prove it.
      Gives {v, s: sort, ok: 0 not one of these, 1 one to choose by hand, 2 good enough to be chosen for somebody, a: second it starts at, d: how long it sounds, l: its key moment counted from there, n: how long the file is, k: its picture, q: a coarse one, to know the same sound in another file by, t: ringing, h: how sharp, b: how much of its hit is deep}. */
  function hear(ch, sorts, weak) {
    const L = ch[0], R = ch[1] || L, n = L.length, x = new Float32Array(n), none = { v: V, s: sorts[0], ok: 0 }; for (let i = 0; i < n; i++) x[i] = (L[i] + R[i]) / 2;
    const m = Math.floor(n / HOP); if (m < 8) return none;
    const E = new Float32Array(m), D = new Float32Array(m), H = new Float32Array(m), a1 = 1 - Math.exp((-2 * Math.PI * 160) / SR), a2 = 1 - Math.exp((-2 * Math.PI * 5000) / SR); let p = 0, q = 0, s = 0, u = 0;
    for (let f = 0, i = 0; f < m; f++) { let e = 0, d = 0, h = 0; for (const z = i + HOP; i < z; i++) { const v = x[i], w = (L[i] - R[i]) / 2; p += a1 * (v - p); q += a1 * (p - q); s += a2 * (v - s); u += a2 * (s - u); e += v * v + w * w; d += q * q; h += (v - u) * (v - u); } E[f] = e / HOP; D[f] = d / HOP; H[f] = h / HOP; }
    const dB = (v) => 10 * Math.log10(v + 1e-11), smooth = (w) => { const out = new Float32Array(m); let sum = 0; const half = w >> 1; for (let i = 0; i < Math.min(half, m); i++) sum += E[i]; for (let i = 0; i < m; i++) { if (i + half < m) sum += E[i + half]; if (i - half - 1 >= 0) sum -= E[i - half - 1]; out[i] = dB(Math.max(0, sum) / (Math.min(m - 1, i + half) - Math.max(0, i - half) + 1)); } return out; };
    const F = smooth(3), S = smooth(21), T = HOP / SR, at = (t) => clamp(Math.round(t / T), 0, m - 1); let top = 0, best = 0; for (let i = 0; i < m; i++) { if (S[i] > S[top]) top = i; if (F[i] > F[best]) best = i; }
    if (F[best] < -48) return none; // as good as silent
    let a = 0, z = m - 1; while (a < m && F[a] < F[best] - 50) a++; while (z > a && F[z] < F[best] - 50) z--; a = Math.max(0, a - 1); z = Math.min(m, z + 2);
    const d = (z - a) * T, mean = (g, i, j) => { let t = 0; i = Math.max(a, Math.floor(i)); j = Math.max(i + 1, Math.min(z, Math.ceil(j))); for (let k = i; k < j; k++) t += g[k]; return t / (j - i); };
    /** Where something strikes: [frame, how suddenly in dB], of the loud moments only. */
    const strikes = []; for (let i = a; i < z - 3; i++) { let now = -200, was = 0; for (let k = 0; k < 4; k++) now = Math.max(now, F[i + k]); if (now < F[best] - 9) continue; let c = 0; for (let k = 2; k < 14; k++) { was += Math.max(F[best] - 60, i - k >= 0 ? F[i - k] : -200); c++; } was /= c; if (now - was > 7) strikes.push([i, now - was]); }
    const hits = []; for (const [i, up] of strikes.slice().sort((g, h) => h[1] - g[1])) if (hits.every(([j]) => Math.abs(i - j) > 24)) hits.push([i, up]); // each one once
    /** The first instant of a strike. */
    const onset = ([i]) => { let k = Math.max(a, i - 3), low = F[Math.max(a, i - 6)], high = low; for (let j = i; j < Math.min(z, i + 5); j++) high = Math.max(high, F[j]); while (k < i + 4 && F[k] < (low + high) / 2) k++; return k; };
    const trend = (i, j) => { let c = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0; for (let k = Math.floor(i); k < j; k += 4) { const y = Math.max(S[k], S[top] - 45); c++; sx += k; sy += y; xx += k * k; yy += y * y; xy += k * y; } const v = Math.sqrt(Math.max(1e-9, (c * xx - sx * sx) * (c * yy - sy * sy))); return (c * xy - sx * sy) / v; }; // from -1, always quieter, to 1, always louder
    const tell = (sort) => {
      let l = 0, ok = 0, good = false;
      if (sort === 'boom') {
        const b = hits.filter(([, up]) => up > 9).sort((g, h) => S[Math.min(m - 1, h[0] + 6)] - S[Math.min(m - 1, g[0] + 6)])[0]; l = b ? onset(b) : a; const deep = mean(D, l, l + 0.45 / T) / Math.max(1e-12, mean(E, l, l + 0.45 / T)), end = l + (z - l) * 0.65, down = mean(S, l, l + 0.15 / T) - mean(S, end, z);
        ok = d < 14 && (l - a) * T < 4 && deep > 0.12 && down > 7 && !!b; good = ok && deep > 0.3 && (l - a) * T < 3.2 && d < 9 && hits.length <= 3; none.b = cent(deep);
      } else if (sort === 'whoosh') {
        l = top; let i = top, j = top; while (i > a && S[i] > S[top] - 14) i--; while (j < z && S[j] > S[top] - 14) j++; let again = false; for (let k = a; k < z; k++) if ((k < i || k > j) && S[k] > S[top] - 7) again = true; // it passes once
        const wide = (j - i) * T; ok = d > 0.12 && d < 6 && wide < 3.4 && !again; good = ok && (l - a) * T > 0.05 && wide < 2.4 && d < 4.5 && hits.length < 3;
      } else if (sort === 'riser') {
        let end = top; while (end < z - 1 && S[end + 1] > S[top] - 5) end++; const b = hits.find(([i, up]) => up > 8 && i > top - 0.35 / T && i < top + 0.12 / T); l = b && (onset(b) - a) * T > 1 ? onset(b) : end; const w = l - a, up = mean(S, a + w * 0.8, l) - mean(S, a, a + w / 3), way = trend(a, l);
        ok = d > 0.9 && w * T > 0.8 && w * T > d * 0.35 && up > 5 && way > 0.45; good = ok && w * T > 1.2 && w * T < 14 && up > 8 && way > 0.62 && hits.filter(([i]) => i < l - 0.3 / T).length < 3;
      } else if (sort === 'fall') {
        const b = hits.find(([i]) => i < a + (z - a) * 0.35); l = b ? onset(b) : top; const w = z - a, down = mean(S, a, a + w / 3) - mean(S, z - w / 3, z), way = trend(l, z);
        ok = d > 0.25 && d < 14 && l - a < w * 0.45 && down > 6 && way < -0.4; good = ok && d < 9 && way < -0.6 && hits.length < 4;
      } else { l = a; while (l < z - 1 && F[l] < F[best] - 8) l++; ok = d < 5; good = d < 2.2; }
      return { l, ok, good };
    };
    let r = null, sort = sorts[0]; for (const y of sorts) { const w = tell(y); if (w.ok) { r = w; sort = y; break; } } if (!r) { if (weak || d > LONG) return none; r = tell(sort); r.l = clamp(r.l, a, z); } if (d > LONG) return none; // its name says it for certain: there to choose, but never chosen for anybody
    const i = a * HOP, j = Math.min(n, z * HOP), t = ringing(x, Math.max(i, r.l * HOP + (sort === 'boom' ? 2600 : -9000)), Math.min(j, r.l * HOP + 32000)); let e = 0, h = 0; for (let k = a; k < z; k++) { e += E[k]; h += H[k]; }
    const look = FX.look({ L: L.subarray(i, j), R: R.subarray(i, j), n: j - i }, 480), deep = none.b != null ? none.b : cent(mean(D, a, z) / Math.max(1e-12, mean(E, a, z)));
    return { v: V, s: sort, ok: r.ok && r.good ? 2 : 1, a: cent(i / SR), d: cent((j - i) / SR), l: cent(clamp((r.l * HOP - i) / SR, 0, (j - i) / SR - 0.01)), n: cent(n / SR), k: FX.sketch(look), q: rough(L, R, i, j), t: cent(t), h: cent(h / Math.max(1e-12, e)), b: deep };
  }

  // ------------------------------------------------------------------ as effects
  const all = new Map(), lost = new Set(); // all: id → {id, name, f: what was heard, here: its folder is there}. lost: those whose file couldn't be found
  const tidy = (s) => String(s).replace(/[<>&"]/g, '').trim() || 'A sound of yours', secs = (d) => (d < 1 ? d.toFixed(2) : d.toFixed(1)) + ' s';
  function enter(id, name, f, here) {
    const had = all.get(id), x = Object.assign(had || { id }, { name: tidy(name), f, here }); all.set(id, x); if (!f || !f.ok) return x; const same = had && KINDS[id] && had.was === f; x.was = f; if (same && KINDS[id].name === x.name) return x;
    KINDS[id] = FX.recorded(id, { name: x.name, say: `${SORTS[f.s][0]}, ${secs(f.d)}`, family: f.s, at: 0, sec: f.d, lead: f.l, lufs: SORTS[f.s][2] }); MG.fxLooks[id] = [f.k, f.d, f.l, 0, '']; return x;
  }
  /** One that nothing is known about, from a song that was made on another computer: it stays on the song, silent, until its folder is here. */
  function stranger(id) { if (!/^@[0-9a-f]{14}$/.test(id)) return false; const f = { v: 0, s: 'boom', ok: 1, a: 0, d: 1, l: 0, n: 1, k: '1'.repeat(FX.PICTURE) }; enter(id, 'A sound that isn’t here', f, false); all.get(id).f = null; return true; }
  for (const [id, name, f] of (window.bgmKnown && window.bgmKnown.sounds) || []) enter(id, name, f, false);

  const ask = async (what, arg) => { const r = await api[what](arg); if (r.failed) throw Object.assign(new Error(r.failed), { code: r.code }); return r.ok; };
  /** The sound of a file as channels at 44,100 a second. */
  async function open(id) {
    const { data } = await ask('ownTake', { id }), b = await new OfflineAudioContext(2, 1, SR).decodeAudioData(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
    return [0, Math.min(1, b.numberOfChannels - 1)].map((c) => b.getChannelData(c));
  }
  const near = new Map(); let miss = () => {};
  /** The recording of one of them for whoever makes the effect (fx-synth.js). The last few are kept. */
  FX.own = (id) => {
    if (near.has(id)) { const p = near.get(id); near.delete(id); near.set(id, p); return p; }
    const p = (async () => {
      const x = all.get(id), f = (x && x.f) || { a: 0, d: 1, l: 0, s: 'boom' }, n = Math.max(2, Math.round(f.d * SR)), own = { name: x ? x.name : '', family: f.s, at: 0, sec: f.d, lead: f.l, lufs: SORTS[f.s][2] }; let ch;
      try { if (!x || !x.f) throw Object.assign(new Error('unknown'), { code: 'GONE' }); const i = Math.round(f.a * SR); ch = (await open(id)).map((d) => { const y = new Float32Array(n); y.set(d.subarray(i, i + n)); for (let k = 0; k < 90 && k < n; k++) { y[k] *= k / 90; y[n - 1 - k] *= k / 90; } return y; }); lost.delete(id); } catch (e) { if (e.code !== 'GONE') throw e; lost.add(id); near.delete(id); miss(id); ch = [new Float32Array(n), new Float32Array(n)]; } // silence, as long as it was: the rest of the song plays on
      return [{ id, own, ch }];
    })();
    near.set(id, p); p.catch(() => near.delete(id)); let sum = 0; for (const k of [...near.keys()].reverse()) { const x = all.get(k); sum += x && x.f ? x.f.d : 1; if (sum > 40 && k !== id) near.delete(k); } return p;
  };

  // ------------------------------------------------------------------ choosing some for somebody
  /** Names that would be a joke, or belong to something else, in somebody's song. They can still be chosen by hand. */
  const ODD = /\b(vines?|memes?|bruh|anime|naruto|minecraft|roblox|mario|sonic|cartoons?|funny|farts?|burps?|scream(s|ing)?|horror|zombies?|monsters?|voices?|vocals?|says?|animals?|dogs?|cats?|birds?|water|splash|swords?|knife|blades?|guns?|gunshots?|punch(es)?|slaps?|boings?|squeaks?|doors?|cars?|rockets?|explosions?|metal(lic)?|clang|bells?|glass|typing|keyboards?|clicks?|notifications?|error|win|lose|gam(e|ing)|coins?|heartbeats?|breath(s|ing)?|laughs?|crowds?|applause|songs?|intro|outro)\b/i;
  /** Machines that start or stop, and the like: only when there is nothing better. */
  const MACHINE = /\b(power ?(up|down)s?|slow ?downs?|machines?|robots?|lasers?|beams?|sci ?fi|spinner|whistles?)\b/i, words = (s) => s.replace(/[_-]+/g, ' ').replace(/([A-Za-z])(\d)/g, '$1 $2').replace(/([a-z])([A-Z])/g, '$1 $2');
  /** Hands out sounds of one sort, one after the other. o: {seed}. Gives of(sort, {room: seconds a riser may take, soft: for quiet music, deep: the deeper the better}) → {k, lead, sec} or null. */
  function hand({ seed = 1 } = {}) {
    const r = new MG.RNG(seed, 'own sounds'), used = new Map(), piles = {};
    const pile = (sort) => { if (piles[sort]) return piles[sort]; const met = new Set(), l = [...all.values()].filter((x) => x.here && x.f && x.f.s === sort && !lost.has(x.id) && KINDS[x.id] && !met.has(x.f.q || x.f.k) && met.add(x.f.q || x.f.k)), fit = l.filter((x) => !ODD.test(words(x.name))), sure = fit.filter((x) => x.f.ok === 2 && !x.weak), good = fit.filter((x) => x.f.ok === 2), some = sure.length >= 6 ? sure : good.length >= 4 ? good : fit; return (piles[sort] = some.map((x) => ({ x, luck: r.float() - (MACHINE.test(words(x.name)) ? 1 : 0) }))); };
    return { r, of(sort, { room = 0, soft = false } = {}) {
      let best = null, most = -1e9; for (const { x, luck } of pile(sort)) {
        const f = x.f; if (sort === 'riser' && room && (f.l > room * 1.6 || f.l < Math.min(1, room * 0.4))) continue; if (sort === 'whoosh' && room && f.l > room) continue;
        const v = 1.3 * luck - 2.2 * f.t - (soft ? 5 : 2.5) * Math.max(0, f.h - 0.12) - 2.5 * (used.get(x.id) || 0) + (sort === 'boom' ? 1.6 * Math.min(0.8, f.b) - 0.25 * Math.max(0, f.l - 0.6) : 0) - (sort === 'riser' && room ? 1.2 * Math.max(0, f.l / room - 1) + 0.5 * Math.max(0, 0.6 - f.l / room) : 0); if (v > most) { most = v; best = x; }
      }
      if (!best) return null; used.set(best.id, (used.get(best.id) || 0) + 1); return { k: best.id, lead: best.f.l, sec: best.f.d };
    } };
  }

  MG.own = { V, SORTS, all, lost, enter, stranger, hear, open, ask, hand, secs, forget(id) { near.delete(id); lost.delete(id); MG.desk.forget(id); }, set onMiss(fn) { miss = fn; } };
})();
