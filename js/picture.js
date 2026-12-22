/* Reads how a song is built from a picture of it: a screenshot of a music player or an editor with a waveform on it.
   A picture can tell where the sections meet, what they are called, how loud each one is, who plays in it if the stems are
   shown, and how long the song is if there are times above it. It can't tell the tune, the chords or the sound.
   Everything is worked out here, on the device: the picture isn't sent anywhere. */
(function () {
  'use strict';
  const MG = (window.MG = window.MG || {});
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
  const middle = (l) => { const s = l.slice().sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
  const fmt = (s) => Math.floor(s / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0');

  // what sections and stems are called elsewhere, and what that is here (see SONGS in forms.js for the letters)
  const SECTIONS = { INTRO: 'n', VERSE: 'V', CHORUS: 'C', BRIDGE: 'B', OUTRO: 'O', INSTRUMENTAL: 'I', 'PRE-CHORUS': 'P', 'PRE CHORUS': 'P', 'POST-CHORUS': 'I', BREAK: 'b', BREAKDOWN: 'b', BUILD: 'P', 'BUILD-UP': 'P', BUILDUP: 'P', DROP: 'C', HOOK: 'C', REFRAIN: 'C', SOLO: 'I', INTERLUDE: 'i', PAUSE: 'Z', ENDING: 'O' };
  const STEMS = { DRUMS: 'drums', PERCUSSION: 'drums', BEATS: 'drums', BASS: 'bass', INSTRUMENTS: 'chords', CHORDS: 'chords', KEYS: 'chords', GUITAR: 'chords', PIANO: 'chords', SYNTHS: 'chords', STRINGS: 'chords', OTHER: 'chords', MUSIC: 'chords', MELODY: 'melody', VOCALS: 'melody', LEAD: 'melody', EXTRAS: 'extras', EFFECTS: 'extras', FX: 'extras' };
  const PARTS = ['drums', 'bass', 'chords', 'melody', 'extras'], USUAL = ['INTRO', 'VERSE', 'CHORUS', 'BRIDGE', 'INSTRUMENTAL', 'OUTRO'];

  // ------------------------------------------------------------------ pixels
  const MOST = 9e6; // larger pictures are made smaller first
  async function pixels(file) {
    const url = URL.createObjectURL(file);
    try {
      const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('not a picture')); i.src = url; });
      const k = Math.min(1, Math.sqrt(MOST / (im.naturalWidth * im.naturalHeight || 1))), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
      const g = c.getContext('2d', { willReadFrequently: true });
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      return { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data, canvas: c };
    } finally { URL.revokeObjectURL(url); }
  }
  /** How different two pixels are: 0 to 765. */
  const far = (d, i, j) => Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]);
  const farFrom = (d, i, c) => Math.abs(d[i] - c[0]) + Math.abs(d[i + 1] - c[1]) + Math.abs(d[i + 2] - c[2]);
  const apart = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  /** The most common colour in a rectangle. */
  function paper(p, x0, y0, x1, y1) {
    const n = new Map(), sx = Math.max(1, Math.floor((x1 - x0) / 240)), sy = Math.max(1, Math.floor((y1 - y0) / 120));
    let best = null;
    for (let y = y0; y <= y1; y += sy) for (let x = x0; x <= x1; x += sx) {
      const i = (y * p.w + x) * 4, k = ((p.d[i] >> 3) << 10) | ((p.d[i + 1] >> 3) << 5) | (p.d[i + 2] >> 3);
      let e = n.get(k); if (!e) n.set(k, (e = [0, 0, 0, 0]));
      e[0] += p.d[i]; e[1] += p.d[i + 1]; e[2] += p.d[i + 2]; e[3]++;
      if (!best || e[3] > best[3]) best = e;
    }
    return best ? [best[0] / best[3], best[1] / best[3], best[2] / best[3]] : [0, 0, 0];
  }

  // ------------------------------------------------------------------ panels: rectangles with a colour of their own
  /** A copy with every pixel averaged with its neighbours to the left and right: squeezed pictures are noisy. */
  function soft(p) {
    const { w, h, d } = p, o = new Uint8ClampedArray(d.length);
    for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) {
      let s = 0, a = y * w * 4 + c; for (let x = 0; x < Math.min(3, w); x++) s += d[a + x * 4];
      for (let x = 0, n = Math.min(3, w); x < w; x++) { o[a + x * 4] = s / n; if (x + 3 < w) { s += d[a + (x + 3) * 4]; n++; } if (x >= 2) { s -= d[a + (x - 2) * 4]; n--; } }
    }
    return { w, h, d: o };
  }
  /** Rectangles at least this wide with a colour of their own: a flat area that begins at one row and ends at another. */
  function panels(p, wide, gap, k) {
    const { w, h, d } = soft(p), q = Math.max(2, Math.round(2 * k)), sides = [[], []]; gap += 7; // the averaging makes every gap wider
    for (let y = 2 * q; y < h - 2 * q; y++) for (const dir of [1, -1]) {
      const A = (y - dir * q) * w * 4, B = (y + dir * q) * w * 4, C = (y + 2 * dir * q) * w * 4, list = sides[dir > 0 ? 0 : 1];
      let a = -1, last = -1, n = 0;
      const end = () => {
        if (a < 0 || last - a < wide || n < (last - a) * 0.7) return;
        const twin = list.find((r) => y - r.y <= 2 && Math.abs(r.a - a) < 8 * k && Math.abs(r.b - last) < 8 * k);
        if (twin) { twin.y = y; twin.a = Math.min(twin.a, a); twin.b = Math.max(twin.b, last); } else list.push({ from: y, y, a, b: last });
      };
      for (let x = 0; x < w; x++) {
        const i = x * 4, jump = far(d, A + i, B + i); if (jump <= 20 || far(d, B + i, C + i) * 1.5 > jump) continue;
        if (a >= 0 && x - last > gap) { end(); a = -1; }
        if (a < 0) { a = x; n = 0; }
        last = x; n++;
      }
      end();
    }
    // the exact row is where the colour jumps most
    sides.forEach((list, side) => list.forEach((r) => {
      let best = 0, row = r.y; const step = Math.max(1, Math.floor((r.b - r.a) / 200));
      for (let y = Math.max(1, r.from - 1); y <= Math.min(h - 1, r.y + 2); y++) { let s = 0; for (let x = r.a; x <= r.b; x += step) s += far(d, ((y - 1) * w + x) * 4, (y * w + x) * 4); if (s > best) { best = s; row = y; } }
      r.y = side ? row - 1 : row;
    }));
    const near = (r, t) => Math.min(r.b, t.b) - Math.max(r.a, t.a) > 0.94 * (Math.max(r.b, t.b) - Math.min(r.a, t.a));
    return sides[0].flatMap((t) => sides[1].filter((x) => x.y > t.y + 14 && near(t, x)).slice(0, 4).map((e) => ({ x0: Math.max(t.a, e.a), x1: Math.min(t.b, e.b), y0: t.y, y1: e.y })));
  }

  // ------------------------------------------------------------------ the waveform inside a rectangle
  /** How much ink stands in each column, and the thin lines that cut the panel into sections. */
  function wave(p, b, k) {
    const { d, w } = p, W = b.x1 - b.x0 + 1, H = b.y1 - b.y0 + 1, at = (x, y) => ((b.y0 + y) * w + b.x0 + x) * 4;
    k = Math.max(k, H / 110);
    // the paper of every column: the colour that its top and its bottom share
    const e = Math.max(1, Math.round(k)), lids = [e, 2 * e, 3 * e + 1, H - 2 - 3 * e, H - 2 - 2 * e, H - 2 - e], skin = [];
    for (let x = 0; x < W; x++) {
      let most = 2, c = null;
      for (const y of lids) { const i = at(x, y); let n = 0, up = 0; for (const q of lids) if (far(d, i, at(x, q)) <= 26) { n++; if (q < H / 2) up++; } if (n > most && up && up < n) { most = n; c = [d[i], d[i + 1], d[i + 2]]; } }
      skin.push(c);
    }
    if (skin.filter(Boolean).length < W * 0.8) return null;
    // the paper around it, without lines and specks
    const thin = Math.round(6 * k) + 1, near = Math.round(15 * k), col = skin.map((c, x) => { const l = skin.slice(Math.max(0, x - near), x + near + 1).filter(Boolean); return l.length ? [0, 1, 2].map((n) => middle(l.map((q) => q[n]))) : null; });
    for (let x = 0, c = col.find(Boolean); x < W; x++) { if (col[x]) c = col[x]; else col[x] = c; }
    // lines from top to bottom; one that goes on above the panel is the play position
    const odd = skin.map((c, x) => (c ? apart(c, col[x]) : 0)), lines = [], heads = [], above = Math.max(0, b.y0 - Math.round(4 * k)), over = (x) => (above * w + clamp(b.x0 + x, 0, w - 1)) * 4;
    for (let x = 0; x < W; x++) {
      if (odd[x] < 24) continue;
      let z = x, most = x, last = x; while (z + 1 < W && z - last <= 1) { z++; if (odd[z] >= 24) { last = z; if (odd[z] > odd[most]) most = z; } }
      const from = x; x = last;
      if (last - from >= thin * 1.6) continue;
      const head = (q) => skin[q] && farFrom(d, over(q), skin[q]) < 90 && far(d, over(q), over(q - thin)) > 90 && far(d, over(q), over(q + thin)) > 90, isHead = []; for (let q = from; q <= last; q++) isHead[q] = head(q);
      if (isHead.some((q) => q)) heads.push(isHead.indexOf(true) + 0.5);
      const own = []; for (let q = from; q <= last; q++) if (!isHead[q] && odd[q] >= odd[most] * (isHead[q - 1] || isHead[q + 1] ? 0.75 : 0.55)) own.push(q);
      if (own.length && !(isHead.some((q) => q) && own.every((q) => odd[q] < 60))) lines.push({ x: (own[0] + own[own.length - 1]) / 2, c: Math.max(...own.map((q) => odd[q])) });
    }
    // two papers next to each other also make a border
    for (let x = 3 * thin; x < W - 3 * thin; x++) {
      const L = col[x - thin], R = col[x + thin], f = apart(L, R); if (f < 30 || lines.some((l) => Math.abs(l.x - x) <= thin * 2)) continue;
      let at1 = x; for (let q = x - thin; q <= x + thin; q++) if (apart(col[q], L) > f / 2) { at1 = q; break; }
      lines.push({ x: at1 - 0.5, c: 1e3 }); x += thin * 2;
    }
    // the specks of a squeezed picture are fainter than real lines; one that is far bolder than all others is a leftover of something else
    const force = lines.filter((l) => l.c < 1e3).map((l) => l.c).sort((q, r) => r - q); while (force.length > 3 && force[0] > force[2] * 2.2) force.shift();
    const bold = force[0] || 0, cuts = lines.filter((l) => l.c >= bold * 0.42 && (l.c === 1e3 || l.c <= bold)).map((l) => l.x).sort((q, r) => q - r);
    // ink: how far each pixel is from its paper
    const ink = new Float32Array(W * H), some = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = farFrom(d, at(x, y), col[x]); ink[y * W + x] = v; if (v > 40 && (x * 7 + y) % 11 === 0) some.push(v); }
    if (some.length < 30) return null;
    some.sort((q, r) => q - r);
    const full = some[Math.floor(some.length * 0.75)], floor = Math.max(16, full * 0.1), last = H - 1 - 2 * e, solid = (x, y) => y >= 0 && y <= last && ink[y * W + x] > full * 0.28; // the outermost rows can be the edge of the next panel
    // the middle line: the rows that have ink nearly everywhere; or the bottom one, if the waveform stands on it
    const cover = []; for (let y = 0; y <= last; y++) { let n = 0; for (let x = 0; x < W; x++) if (solid(x, y) || (x && solid(x - 1, y)) || (x > 1 && solid(x - 2, y))) n++; cover.push(n / W); }
    const top = Math.max(...cover.slice(Math.round(H * 0.12))), rows = cover.map((c, y) => (c >= top - 0.06 ? y : -1)).filter((y) => y > H * 0.12);
    if (!rows.length) return null;
    const reach = (mid) => { const up = new Uint16Array(W), down = new Uint16Array(W); for (let x = 0; x < W; x++) { let u = mid, z = mid; while (solid(x, u - 1) || solid(x, u - 2)) u--; while (solid(x, z + 1) || solid(x, z + 2)) z++; up[x] = mid - u; down[x] = z - mid; } return { up, down }; };
    let mid = rows[rows.length - 1], r = reach(mid); const low = mean([...r.down]) < mean([...r.up]) * 0.16 && mean([...r.up]) > 2;
    if (!low) { mid = middle(rows); r = reach(mid); }
    // how loud: the ink on one side of the middle line, as a share of the room there is
    const room = low ? mid - Math.round(H * 0.08) : last - mid, level = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      let most = full * 0.5, s = 0;
      for (let q = 0; q <= room; q++) most = Math.max(most, ink[(low ? mid - q : mid + q) * W + x]);
      for (let q = 0; q <= room; q++) { const v = ink[(low ? mid - q : mid + q) * W + x]; if (v > floor) s += Math.min(1, v / most); }
      level[x] = s / Math.max(1, room);
    }
    for (const l of cuts.concat(heads)) for (let x = Math.max(0, Math.floor(l) - 2); x <= Math.min(W - 1, Math.ceil(l) + 2); x++) level[x] = NaN; // the lines aren't sound
    return { ink, W, H, col, lines: cuts, heads, up: r.up, down: r.down, level, mid, low, full, floor, cover: top };
  }
  /** How much of the ink is made of a few colours: a drawing has some, a photo has hundreds. */
  function plain(p, b, v) {
    const n = new Map(); let all = 0;
    for (let y = 0; y < v.H; y += 2) for (let x = 0; x < v.W; x += 3) { if (v.ink[y * v.W + x] < v.full * 0.35) continue; const i = ((y + b.y0) * p.w + x + b.x0) * 4, c = ((p.d[i] >> 4) << 8) | ((p.d[i + 1] >> 4) << 4) | (p.d[i + 2] >> 4); n.set(c, (n.get(c) || 0) + 1); all++; }
    return all ? [...n.values()].sort((a, z) => z - a).slice(0, 10).reduce((a, x) => a + x, 0) / all : 0;
  }
  /** How much a rectangle looks like a waveform: ink nearly everywhere along one line, in one piece in every column,
      uneven from one column to the next, and alike above and below the line (or standing on it). */
  function likeWave(v, b) {
    if (!v || v.cover < 0.6) return 0;
    const { W, H, up, down, ink, full, mid } = v, n = up.length, tall = Array.from(up, (u, x) => u + down[x]), m = mean(tall), sd = Math.sqrt(mean(tall.map((x) => (x - m) * (x - m))));
    const lag = Math.max(1, Math.round(H / 110)); let turns = 0, odd = 0, off = 0; for (let x = lag; x < n; x++) if (Math.abs(tall[x] - tall[x - lag]) >= Math.max(1, H * 0.01)) turns++;
    let peaks = 0, way = 0, end = tall[0]; for (const x of tall) { if (way >= 0 && x < end - H * 0.05) { peaks++; way = -1; end = x; } else if (way <= 0 && x > end + H * 0.05) { way = 1; end = x; } else if (way > 0 ? x > end : x < end) end = x; }
    if (m < Math.max(2, H * 0.04) || sd < H * 0.03 || sd > m * 1.15 || turns < n * 0.3 || peaks < 20 || tall.filter((x) => x > H * 0.96).length > n * 0.6) return 0;
    const mu = mean([...up]), md = mean([...down]); for (let x = 0; x < n; x++) off += Math.abs(up[x] - down[x]);
    const even = md < mu * 0.2 ? 1 : 1 - Math.min(1, off / n / (mu + md)); if (even < 0.55) return 0;
    for (let x = 0; x < W; x += 2) { let c = 0; for (let y = Math.round(H * 0.25); y < H; y++) if ((y < mid - up[x] - 1 || y > mid + down[x] + 1) && ink[y * W + x] > full * 0.3) c++; if (c > 2) odd++; }
    return even * Math.max(0, 1 - (odd * 2.5) / W) ** 2 * Math.min(1, (m / H) * 3) * Math.min(1, (sd / H) * 8) * Math.min(1, (turns / n) * 3) * Math.sqrt((b.x1 - b.x0) * (b.y1 - b.y0));
  }
  /** A waveform that is drawn straight onto the page: a long row of ink with something uneven standing on it. */
  function bare(p, wide, gap) {
    const { d, w, h } = p, page = paper(p, 0, 0, w - 1, h - 1), out = [], on = (x, y) => farFrom(d, (y * w + x) * 4, page) > 30, groups = [];
    for (let y = 3; y < h - 3; y++) {
      let a = -1, last = -1, n = 0;
      const end = () => { if (a < 0 || last - a < wide || n < (last - a) * 0.45) return; const r = { y, a, b: last }, g = groups.find((q) => y - q.y <= 2 && Math.min(q.best.b, r.b) > Math.max(q.best.a, r.a)); if (!g) groups.push({ y, best: r }); else { g.y = y; if (r.b - r.a > g.best.b - g.best.a + 2) g.best = r; } };
      for (let x = 0; x < w; x++) if (on(x, y)) { if (a >= 0 && x - last > gap) { end(); a = -1; } if (a < 0) { a = x; n = 0; } last = x; n++; }
      end();
    }
    for (const { best: r } of groups) { // how high the ink stands above and below its longest row
      const spans = []; let y0 = r.y, y1 = r.y;
      for (let x = r.a; x <= r.b; x++) { if (!on(x, r.y)) continue; let u = r.y, v = r.y; while (u > 0 && on(x, u - 1)) u--; while (v < h - 1 && on(x, v + 1)) v++; spans.push([x, u, v]); y0 = Math.min(y0, u); y1 = Math.max(y1, v); }
      const hs = spans.map((q) => q[2] - q[1]), m = mean(hs), sd = Math.sqrt(mean(hs.map((x) => (x - m) * (x - m)))); let turns = 0, holes = 0;
      if (y1 - y0 < 12 || y1 - y0 > h * 0.8 || m < 3 || sd < m * 0.14) continue;
      hs.forEach((x, i) => { if (i && Math.abs(x - hs[i - 1]) >= 1) turns++; });
      for (const [x, u, v] of spans) { let more = 0; for (let y = y0; y <= y1; y++) if ((y < u - 1 || y > v + 1) && on(x, y)) more++; if (more > 1) holes++; } // letters have holes, sound has none
      if (turns < hs.length * 0.2 || holes > hs.length * 0.12) continue;
      out.push({ x0: r.a, x1: r.b, y0: Math.max(0, y0 - 3), y1: Math.min(h - 1, y1 + 3) });
    }
    return out;
  }

  // ------------------------------------------------------------------ small print
  const FONTS = ['Inter, "Helvetica Neue", Arial, sans-serif', 'Arial, Helvetica, sans-serif', 'Archivo, sans-serif', '"Segoe UI", Roboto, system-ui, sans-serif'], WEIGHTS = [600, 700];
  const drawn = new Map(), SIZE = 40;
  /** A word drawn large, trimmed, with running sums, so that the mean of any part of it is quick to find. */
  function word(text, font, weight) {
    const key = text + '|' + font + weight; let t = drawn.get(key);
    if (t) return t;
    const c = word.c || (word.c = document.createElement('canvas')), g = c.getContext('2d', { willReadFrequently: true });
    c.width = 16; c.height = 60; g.font = `${weight} ${SIZE}px ${font}`; c.width = Math.ceil(g.measureText(text).width) + 16;
    g.font = `${weight} ${SIZE}px ${font}`; g.textBaseline = 'alphabetic'; g.fillText(text, 8, 46);
    const { data } = g.getImageData(0, 0, c.width, c.height); let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (data[(y * c.width + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, sum = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) for (let x = 0, r = 0; x < w; x++) { r += data[((y + y0) * c.width + x + x0) * 4 + 3] / 255; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + r; }
    drawn.set(key, (t = { w, h, sum }));
    return t;
  }
  const part = (t, xa, ya, xb, yb) => { // the mean ink between two corners of a drawn word; outside of it there is none
    const X0 = clamp(Math.round(xa), 0, t.w), X1 = clamp(Math.round(xb), 0, t.w), Y0 = clamp(Math.round(ya), 0, t.h), Y1 = clamp(Math.round(yb), 0, t.h), W = t.w + 1;
    return X1 <= X0 || Y1 <= Y0 ? 0 : (t.sum[Y1 * W + X1] - t.sum[Y0 * W + X1] - t.sum[Y1 * W + X0] + t.sum[Y0 * W + X0]) / Math.max(1, (xb - xa) * (yb - ya));
  };
  /** How well a word fits some print, from -1 to 1. s: {v (ink, 0 to 1), w, h, x0, x1 (its first and last inked column), y0, y1, room (columns until it is cut off)} */
  function fits(s, t, close) {
    const H = s.y1 - s.y0 + 1; let best = -1;
    for (const tall of close ? [H - 0.5, H, H + 0.6] : [H]) for (const sx of close ? [0.88, 0.94, 1, 1.06, 1.12] : [0.9, 1, 1.1]) {
      const ky = t.h / tall, kx = ky / sx, len = t.w / kx, cut = s.x0 + len > s.room + 1; // a word that runs on past the end of its section
      const end = Math.min(s.w - 1, s.room, Math.ceil(Math.max(s.x1, cut ? 0 : s.x0 + len)) + 1);
      if (!cut && Math.abs(s.x0 + len - 1 - s.x1) > Math.max(2.5, H * 0.45)) continue;
      for (const dx of close ? [-0.6, -0.2, 0.2, 0.6] : [-0.2, 0.3]) for (const dy of close ? [-0.4, 0, 0.4] : [0]) {
        let n = 0, a = 0, b = 0, aa = 0, bb = 0, ab = 0;
        for (let y = Math.max(0, s.y0 - 1); y <= Math.min(s.h - 1, s.y1 + 1); y++) for (let x = Math.max(0, s.x0 - 1); x <= end; x++) {
          const u = s.v[y * s.w + x]; if (u !== u) continue;
          const v = part(t, (x - s.x0 - dx) * kx, (y - s.y0 - dy) * ky, (x + 1 - s.x0 - dx) * kx, (y + 1 - s.y0 - dy) * ky);
          n++; a += u; b += v; aa += u * u; bb += v * v; ab += u * v;
        }
        const va = aa - (a * a) / n, vb = bb - (b * b) / n; if (n < 12 || va <= 0 || vb <= 0) continue;
        best = Math.max(best, (ab - (a * b) / n) / Math.sqrt(va * vb));
      }
    }
    return best;
  }
  /** How alike two prints are, from -1 to 1. One that is cut off is compared as far as it goes. */
  function alike(a, b) {
    const la = a.x1 - a.x0, lb = b.x1 - b.x0, H = Math.min(a.y1 - a.y0, b.y1 - b.y0) + 1, cut = (s) => s.x1 >= s.room - 2;
    if (Math.abs(la - lb) > Math.max(2, H * 0.3) && !cut(la < lb ? a : b)) return 0;
    let best = -1; const len = Math.min(la, lb);
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
      let n = 0, p = 0, q = 0, pp = 0, qq = 0, pq = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x <= len; x++) {
        const X = b.x0 + x + dx, Y = b.y0 + y + dy; if (X < 0 || X >= b.w || Y < 0 || Y >= b.h) continue;
        const u = a.v[(a.y0 + y) * a.w + a.x0 + x], v = b.v[Y * b.w + X]; if (u !== u || v !== v) continue;
        n++; p += u; q += v; pp += u * u; qq += v * v; pq += u * v;
      }
      const va = pp - (p * p) / n, vb = qq - (q * q) / n; if (n > 20 && va > 0 && vb > 0) best = Math.max(best, (pq - (p * q) / n) / Math.sqrt(va * vb));
    }
    return best;
  }
  /** Reads several prints that are set in the same type: for each of them the best word and how well it fits.
      Prints that look the same are the same word, so they are read together. */
  function readAll(prints, words, taste = () => 0) {
    const cased = words.flatMap((w) => [[w, w], [w[0] + w.slice(1).toLowerCase(), w]]), types = FONTS.flatMap((font) => WEIGHTS.map((weight) => ({ font, weight }))), group = prints.map((_, i) => i);
    for (let i = 0; i < prints.length; i++) for (let j = 0; j < i; j++) if (group[i] !== group[j] && alike(prints[i], prints[j]) > 0.8) { const old = group[i]; group.forEach((g, n) => { if (g === old) group[n] = group[j]; }); }
    const sets = [...new Set(group)].map((g) => group.map((x, i) => (x === g ? i : -1)).filter((i) => i >= 0));
    for (const t of types) {
      const f = prints.map((s) => cased.map(([text]) => fits(s, word(text, t.font, t.weight))));
      t.like = sets.map((l) => cased.map(([text, w], c) => ({ text, w, f: mean(l.map((i) => f[i][c])) })).sort((a, b) => b.f - a.f).slice(0, 5));
      t.sum = t.like.reduce((a, l, n) => a + l[0].f * sets[n].length, 0);
    }
    let best = null;
    for (const t of types.sort((a, b) => b.sum - a.sum).slice(0, 2)) {
      const got = sets.map((l, n) => t.like[n].map(({ text, w }) => ({ w, f: mean(l.map((i) => fits(prints[i], word(text, t.font, t.weight), true))), more: mean(l.map((i) => taste(w, i))) })).sort((a, b) => b.f + b.more - a.f - a.more)[0]), sum = got.reduce((a, g, n) => a + g.f * sets[n].length, 0);
      if (!best || sum > best.sum) best = { sum, got: prints.map((_, i) => got[sets.findIndex((l) => l.includes(i))]) };
    }
    return best ? best.got : [];
  }
  /** The first line of print in a rectangle. */
  function print(p, x0, y0, x1, y1, tallest) {
    x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(p.w - 1, Math.round(x1)); y1 = Math.min(p.h - 1, Math.round(y1));
    const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w < 8 || h < 5) return null;
    const back = paper(p, x0, y0, x1, y1), v = new Float32Array(w * h); let most = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const f = farFrom(p.d, ((y + y0) * p.w + x + x0) * 4, back); v[y * w + x] = f; most = Math.max(most, f); }
    if (most < 45) return null;
    for (let i = 0; i < v.length; i++) v[i] = v[i] / most;
    const rows = []; for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x++) if (v[y * w + x] > 0.3) n++; rows.push(n); }
    for (let a = 0; a < h; a++) {
      if (rows[a] < 2) continue;
      let z = a; while (z + 1 < h && rows[z + 1] >= 1) z++;
      if (z - a >= 3 && z - a + 1 <= tallest) {
        const tall = z - a + 1, inked = []; for (let x = 0; x < w; x++) { let n = 0; for (let y = a; y <= z; y++) if (v[y * w + x] > 0.3) n++; inked.push(n); }
        const first = inked.findIndex((n) => n > 0); let last = first;
        for (let x = first; x < w && x - last <= tall * 1.1; x++) if (inked[x]) last = x;
        if (last - first >= tall * 0.8) return { v, w, h, x0: first, x1: last, y0: a, y1: z, room: w - 1 };
      }
      a = z;
    }
    return null;
  }

  /** The names at the top of the sections. */
  function names(p, b, v, edges, likely) {
    const { W, H, ink, full } = v, most = Math.max(5, Math.round(H * 0.3)), look = Math.round(H * 0.5), secs = edges.slice(0, -1).map((a, i) => ({ a: Math.ceil(a) + 2, z: Math.floor(edges[i + 1]) - 2 })), able = secs.filter((s) => s.z - s.a >= 12);
    if (!able.length) return edges.slice(1).map(() => null);
    // rows where most sections have some ink near their left end
    const has = []; for (let y = 0; y < Math.min(H, most + 6); y++) has.push(able.filter((s) => { let n = 0; for (let x = s.a; x <= Math.min(s.z, s.a + look); x++) if (ink[y * W + x] > full * 0.22) n++; return n >= 2; }).length / able.length);
    let y0 = Math.max(1, Math.round(H / 60)), y1 = 0;
    for (; ; y0 = y1 + 1) { while (y0 < has.length && has[y0] < 0.45) y0++; if (y0 >= has.length || y0 > most) return secs.map(() => null); y1 = y0; while (y1 + 1 < has.length && has[y1 + 1] >= 0.45) y1++; if (y1 - y0 >= 3) break; }
    if (y1 - y0 > most) return secs.map(() => null);
    const top = Math.max(0, y0 - 2), end = Math.min(H - 1, y1 + 2), prints = secs.map((s) => {
      const w = s.z - s.a + 1, h = end - top + 1; if (w < 8) return null;
      const u = new Float32Array(w * h); let strong = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = ink[(y + top) * W + x + s.a]; u[y * w + x] = q; if (y >= y0 - top && y <= y1 - top) strong = Math.max(strong, q); }
      if (strong < 40) return null;
      for (let i = 0; i < u.length; i++) u[i] = Math.min(1, u[i] / strong);
      // a peak of the sound that reaches up into the name hides that column
      for (let x = 0; x < w; x++) if (ink[Math.min(H - 1, y1 + 2) * W + x + s.a] > full * 0.3 && ink[Math.min(H - 1, y1 + 3) * W + x + s.a] > full * 0.3) for (let y = 0; y < h; y++) u[y * w + x] = NaN;
      const tall = y1 - y0 + 1, inked = (x) => { for (let y = y0 - top; y <= y1 - top; y++) if (u[y * w + x] > 0.3) return true; return false; };
      let first = 0; while (first < w && !inked(first)) first++;
      if (first > look) return null;
      let last = first; for (let x = first; x < w && x - last <= Math.max(3, tall * 0.8); x++) if (inked(x) || u[x] !== u[x]) last = x;
      while (last > first && u[last] !== u[last]) last--;
      return last - first < tall ? null : { v: u, w, h, x0: first, x1: last, y0: y0 - top, y1: y1 - top, room: w - 1 };
    }), real = prints.filter(Boolean);
    if (!real.length) return secs.map(() => null);
    const own = prints.map((s, n) => (s ? likely[n] : null)).filter((x, n) => prints[n]), got = readAll(real, Object.keys(SECTIONS), (w, n) => (USUAL.includes(w) ? 0.05 : 0) + (SECTIONS[w] === own.filter(Boolean)[n] ? 0.03 : 0)); let i = 0;
    return prints.map((s) => { const g = s && got[i++]; return g && g.f > 0.5 ? g : null; });
  }

  /** Seconds per pixel, from the times above a waveform: equal steps, all of them read together. */
  function clock(p, b, k) {
    const y0 = Math.max(0, b.y0 - Math.round(clamp((b.y1 - b.y0) * 0.6, 34 * k, 90 * k))), y1 = b.y0 - 2, x0 = Math.max(0, b.x0 - Math.round(24 * k)), x1 = Math.min(p.w - 1, b.x1 + Math.round(24 * k)), w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (h < 8) return null;
    const v = new Float32Array(w * h), all = [];
    for (let y = 0; y < h; y++) { const back = paper(p, x0, y + y0, x1, y + y0); for (let x = 0; x < w; x++) { const f = farFrom(p.d, ((y + y0) * p.w + x + x0) * 4, back); v[y * w + x] = f; if (f > 40) all.push(f); } }
    if (all.length < 40) return null;
    all.sort((a, z) => a - z); const strong = all[Math.floor(all.length * 0.6)]; for (let i = 0; i < v.length; i++) v[i] = Math.min(1, v[i] / strong);
    // connected bits of ink; figures are the ones that share a height and a line
    const seen = new Uint8Array(w * h), bits = [];
    for (let i = 0; i < v.length; i++) {
      if (seen[i] || v[i] < 0.42) continue;
      const q = [i], c = { x0: w, x1: 0, y0: h, y1: 0 }; seen[i] = 1;
      while (q.length) { const j = q.pop(), x = j % w, y = (j - x) / w; c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y); for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) { const X = x + a, Y = y + e, n = Y * w + X; if (X >= 0 && X < w && Y >= 0 && Y < h && !seen[n] && v[n] >= 0.42) { seen[n] = 1; q.push(n); } } }
      const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1; if (ch >= 4 && ch <= 26 * k && cw >= 2 && cw <= ch * 5) bits.push(c);
    }
    let line = []; for (const c of bits) { if (c.x1 - c.x0 + 1 < (c.y1 - c.y0 + 1) * 0.45) continue; // a mark of the scale, not a figure
       const l = bits.filter((q) => Math.abs(q.y0 - c.y0) <= 1 && Math.abs(q.y1 - c.y1) <= 1); if (l.length > line.length) line = l; }
    if (line.length < 4) return null;
    const top = Math.min(...line.map((c) => c.y0)), low = Math.max(...line.map((c) => c.y1)), tall = low - top + 1, marks = [];
    for (const c of line.sort((a, z) => a.x0 - z.x0)) { const m = marks[marks.length - 1]; if (m && c.x0 - m.x1 <= Math.max(3, tall * 0.75)) m.x1 = Math.max(m.x1, c.x1); else marks.push({ x0: c.x0, x1: c.x1 }); }
    const labels = marks.filter((m) => m.x1 - m.x0 >= tall * 1.1 && m.x1 - m.x0 <= tall * 6); if (labels.length < 3) return null;
    // the distance that most neighbours share
    const mid = (m) => (m.x0 + m.x1) / 2, steps = labels.slice(1).map((m, i) => mid(m) - mid(labels[i])), usual = middle(steps), like = steps.filter((s) => Math.abs(s - usual) < Math.max(4, usual * 0.08));
    if (like.length < Math.max(2, steps.length * 0.4)) return null;
    let pitch = mean(like);
    const from = labels.find((m, i) => Math.abs(steps[i] - usual) < Math.max(4, usual * 0.08)), good = labels.map((m) => ({ m, n: Math.round((mid(m) - mid(from)) / pitch) })).filter(({ m, n }) => Math.abs(mid(m) - mid(from) - n * pitch) < Math.max(4, pitch * 0.09));
    const mn = mean(good.map((g) => g.n)), mx = mean(good.map((g) => mid(g.m))); pitch = good.reduce((a, g) => a + (g.n - mn) * (mid(g.m) - mx), 0) / good.reduce((a, g) => a + (g.n - mn) ** 2, 0);
    const first = Math.round((mx - mn * pitch + x0 - b.x0) / pitch); // how many steps after the start the label with n = 0 stands
    const prints = good.map(({ m, n }) => ({ i: n + first, s: { v, w, h, x0: m.x0, x1: m.x1, y0: top, y1: low, room: w - 1 } })).filter((q) => q.i >= 0);
    if (prints.length < 3) return null;
    const all1 = [], says = [fmt, (s) => fmt(s).padStart(5, '0'), (s) => String(s), (s) => s + 's'], score = (c, close) => mean(prints.map((q) => Math.max(0, fits(q.s, word(says[c.say](q.i * c.step), c.font, c.weight), close))));
    const quick = (say) => { for (const step of [1, 2, 5, 10, 15, 20, 30, 60, 120]) for (const font of FONTS) for (const weight of [400, 600]) { const c = { step, say, font, weight }; c.f = score(c); all1.push(c); } all1.sort((a, z) => z.f - a.f); };
    quick(0); if (all1[0].f < 0.6) [1, 2, 3].forEach(quick); // 0:15, or else 00:15, 15 or 15s
    const tops = [...new Set(all1.map((c) => c.step))].slice(0, 3).map((step) => Math.max(...all1.filter((c) => c.step === step).slice(0, 2).map((c) => score(c, true)))), steps1 = [...new Set(all1.map((c) => c.step))].slice(0, 3), n = tops.indexOf(Math.max(...tops)), next = Math.max(...tops.filter((x, i) => i !== n));
    return tops[n] > 0.5 && tops[n] - next > 0.02 ? { perPixel: steps1[n] / pitch, step: steps1[n], pitch, sure: tops[n], start: x0 + mx - (mn + first) * pitch } : null;
  }

  // ------------------------------------------------------------------ the stems below
  const hue = (c) => { const [r, g, b] = c, m = Math.max(r, g, b), n = Math.min(r, g, b), q = m - n || 1, h = m === r ? ((g - b) / q) % 6 : m === g ? (b - r) / q + 2 : (r - g) / q + 4; return (h * 60 + 360) % 360; };
  function stems(p, b, k, edges, heads) {
    const tall = b.y1 - b.y0, low = Math.min(p.h - 1, b.y1 + Math.round(tall * 8)), page = paper(p, 0, 0, p.w - 1, p.h - 1), W = b.x1 - b.x0 + 1, secs = edges.slice(0, -1).map((a, i) => [Math.ceil(b.x0 + a) + 2, Math.floor(b.x0 + edges[i + 1]) - 2]);
    // rows with a paper of their own, or else boxes that stand on the page with empty rows between them
    const own = [], apartRows = [];
    for (let y = b.y1 + 1; y <= low; y++) {
      const c = paper(p, b.x0, y, b.x1, y), l = own[own.length - 1]; if (l && apart(l.c, c) <= 12) l.y1 = y; else own.push({ y0: y, y1: y, c });
      let n = 0; for (let x = b.x0; x <= b.x1; x += 2) if (farFrom(p.d, (y * p.w + x) * 4, page) > 16) n++;
      const f = n * 2 > W * 0.03 && !(n * 2 > W * 0.97 && farFrom(p.d, (Math.max(0, y - 1) * p.w + b.x0 + 9) * 4, page) < 16 && farFrom(p.d, (Math.min(p.h - 1, y + 1) * p.w + b.x0 + 9) * 4, page) < 16), m = apartRows[apartRows.length - 1];
      if (f) { if (m && m.y1 === y - 1) m.y1 = y; else apartRows.push({ y0: y, y1: y }); }
    }
    // a busy waveform can cover its paper in the middle rows: the same paper above and below makes one row
    for (let i = 0; i < own.length; i++) for (let j = own.length - 1; j > i + 1; j--) if (apart(own[i].c, own[j].c) <= 12 && own[j].y0 - own[i].y1 < tall * 0.6 && own[j].y0 - own[i].y1 < (own[j].y1 - own[i].y0) * 0.6) { own[i].y1 = own[j].y1; own.splice(i + 1, j - i); break; }
    const inOrder = (rows) => { // the first ones of the same height that follow each other closely
      const tallish = rows.filter((r) => r.y1 - r.y0 >= 14 && r.y1 - r.y0 <= tall * 1.6), first = tallish.find((r) => r.y0 - b.y1 <= tall * 0.6), out = []; if (!first) return out;
      for (const r of tallish) { if (r.y0 < first.y0) continue; const l = out[out.length - 1]; if (Math.abs(r.y1 - r.y0 - (first.y1 - first.y0)) > (first.y1 - first.y0) * 0.25 || (l && r.y0 - l.y1 > (first.y1 - first.y0) * 0.5)) break; out.push(r); }
      return out;
    };
    const A = inOrder(own), B = inOrder(apartRows), list = B.length > A.length ? B : A;
    if (list.length < 2) return [];
    for (const r of list) { r.c = paper(p, b.x0, r.y0 + 1, b.x1, r.y0 + Math.max(2, Math.round((r.y1 - r.y0) * 0.25))); r.bare = secs.filter(([a, z]) => z > a && apart(paper(p, a, r.y0 + 1, z, r.y1 - 1), page) < 12).length; }
    const boxed = list.some((r) => r.bare) && list.some((r) => r.bare < secs.length); // boxes that show where each one plays
    const lanes = list.map((r) => {
      const H = r.y1 - r.y0 + 1; let tint = [0, 0, 0, 0];
      const much = secs.map(([a, z]) => {
        if (z <= a) return 0;
        const skin = boxed ? page : r.c; let s = 0, n = 0;
        for (let x = a; x <= z; x++) { if (heads.some((q) => Math.abs(b.x0 + q - x) <= 2 * k + 1)) continue; let c = 0; for (let y = r.y0 + Math.round(H * 0.3); y <= r.y1 - 1; y++) { const q = (y * p.w + x) * 4, f = farFrom(p.d, q, skin); if (f > (boxed ? 16 : 45)) { c++; const sat = Math.max(p.d[q], p.d[q + 1], p.d[q + 2]) - Math.min(p.d[q], p.d[q + 1], p.d[q + 2]); if (sat > 50) tint = [tint[0] + p.d[q], tint[1] + p.d[q + 1], tint[2] + p.d[q + 2], tint[3] + 1]; } } s += Math.max(0, c - 1.5 * k); n++; }
        return n ? s / n / H : 0;
      }), top = Math.max(...much);
      return { y0: r.y0, y1: r.y1, much, plays: much.map((m) => (boxed ? m > 0.25 : m > Math.max(0.012, top * 0.14))), hue: tint[3] ? hue(tint.map((x) => x / tint[3])) : null, label: boxed ? null : print(p, b.x0 + 3 * k, r.y0 + 1, Math.min(b.x1, b.x0 + 130 * k), r.y0 + H * 0.45, H * 0.4), side: boxed ? print(p, Math.max(0, b.x0 - 215 * k), r.y0 + 1, b.x0 - 90 * k, r.y0 + H * 0.6, H * 0.4) : null };
    }).filter((l) => l.plays.some((x) => x));
    // what they're called: printed on them, or beside them, or else by their colour
    for (const where of ['label', 'side']) {
      const have = lanes.filter((l) => l[where]); if (have.length < 2) continue;
      const got = readAll(have.map((l) => l[where]), Object.keys(STEMS)); have.forEach((l, i) => { if (got[i] && got[i].f > 0.55 && !(l.f > got[i].f)) { l.part = STEMS[got[i].w]; l.f = got[i].f; } });
    }
    const blue = lanes.some((l) => l.hue > 200 && l.hue < 235);
    for (const l of lanes) if (!l.part && l.hue != null) l.part = blue ? (l.hue < 28 || l.hue > 340 ? 'drums' : l.hue < 70 ? 'bass' : l.hue < 180 ? 'chords' : l.hue < 240 ? 'melody' : 'extras') : l.hue > 80 && l.hue < 180 ? 'drums' : l.hue > 15 && l.hue < 60 ? 'bass' : l.hue > 240 && l.hue < 295 ? 'melody' : 'chords';
    return lanes.filter((l) => l.part);
  }

  // ------------------------------------------------------------------ without lines: where the level changes
  /** Cuts a curve into pieces that are each about as loud from end to end. */
  function cutUp(level, seconds) {
    const N = Math.min(240, level.length), v = Array.from({ length: N }, (_, i) => { const l = [...level.slice(Math.floor((i / N) * level.length), Math.max(1, Math.floor(((i + 1) / N) * level.length)))].filter((x) => x === x); return l.length ? mean(l) : 0; }), top = Math.max(...v) || 1;
    const s1 = [0], s2 = [0]; v.forEach((x) => { x /= top; s1.push(s1[s1.length - 1] + x); s2.push(s2[s2.length - 1] + x * x); });
    const cost = (a, z) => { const n = z - a, s = s1[z] - s1[a]; return s2[z] - s2[a] - (s * s) / n; }, least = Math.max(3, Math.round(N * clamp(7 / (seconds || 130), 0.035, 0.2))), pay = 0.07 * Math.sqrt(N / 240) + 0.015 * N / 60;
    const best = [0], from = [0]; for (let z = 1; z <= N; z++) { best[z] = Infinity; for (let a = 0; a <= z - least; a++) { const c = best[a] + cost(a, z) + pay; if (c < best[z]) { best[z] = c; from[z] = a; } } }
    const cuts = []; for (let z = N; z > 0; z = from[z]) { if (!Number.isFinite(best[z])) return []; if (from[z]) cuts.unshift(from[z] / N); }
    return cuts;
  }
  /** Names for sections that have none, from how loud they are and where they stand. */
  function guess(secs) {
    const top = Math.max(...secs.map((s) => s.m)) || 1, l = secs.map((s) => s.m / top), n = secs.length;
    return secs.map((s, i) => {
      const next = l[i + 1] || 0, last = l[i - 1] || 0, share = s.z - s.a;
      if (l[i] < 0.12 && share < 0.06 && i && i < n - 1) return 'Z';
      if (!i && l[i] < 0.75 && n > 2) return 'n';
      if (i === n - 1 && n > 2 && l[i] < 0.6) return 'O';
      if (l[i] > 0.8) return 'C';
      if (i > n * 0.45 && l[i] < 0.5 && next > l[i] * 1.4 && last > l[i] * 1.4) return 'B';
      if (s.b > s.f * 1.5 && next > 0.8) return 'P';
      return 'V';
    });
  }

  // ------------------------------------------------------------------ all together
  /** Reads one picture. box: where the waveform is, if somebody has shown it ({x0, y0, x1, y1} in pixels).
      Returns null if there is no waveform, or {box, seconds, secs: [{a, z (0 to 1), m, f, b (level: all of it, its beginning, its end), tag, name, sure, off}], lanes}. */
  function read(p, box) {
    if (!box) return look(p, null);
    const h = Math.min(box.y1 - box.y0, 140 * Math.max(1, p.w / 1500)), got = [];
    for (const m of [0, 0.05, -0.03, 0.12, -0.07]) { // a box drawn by hand is never exact: what two sizes of it agree on counts, or else the reading that finds most
      const r = look(p, { x0: box.x0 - m * h, x1: box.x1 + m * h, y0: box.y0 - m * h, y1: box.y1 + m * h }); if (!r) continue;
      const named = r.secs.filter((s) => s.name).length, share = (r.box.x1 - r.box.x0) / (box.x1 - box.x0), same = r.secs.map((s) => s.tag).join('') + Math.round(r.seconds || 0);
      r.much = (r.seconds ? 1 : 0) + Math.min(named, 10) / 5 + (r.lanes.length ? 0.5 : 0) + Math.min(1, share) - (r.lined && !named ? 1 : 0); // lines without a single name are more likely gaps between bars
      if (share > 0.8 && !(r.lined && !named) && got.some((g) => g.same === same)) return r;
      got.push({ r, same });
    }
    const best = got.reduce((a, g) => (a && a.much >= g.r.much - 0.05 ? a : g.r), null);
    return best && best.much > 1.3 ? best : null; // without names, times or a second opinion it is no waveform
  }
  function look(p, box) {
    let k = Math.max(1, p.w / 1500), b = null, v = null;
    const gap = Math.round(8 * k), wide = Math.max(120, p.w * 0.2), all = (q, w) => pick(q, panels(q, w, gap, k).concat(bare(q, w, gap)), k) || (q.w > q.h * 3 && pick(q, [{ x0: 0, y0: 0, x1: q.w - 1, y1: q.h - 1 }], k, true));
    if (box) { // the rectangle somebody drew: the panel inside it, or all of it
      const x = Math.max(0, Math.round(box.x0)), y = Math.max(0, Math.round(box.y0)), got = all(crop(p, box), (box.x1 - box.x0) * 0.6);
      b = got ? { x0: got[0].x0 + x, x1: got[0].x1 + x, y0: got[0].y0 + y, y1: got[0].y1 + y } : { x0: x, y0: y, x1: Math.min(p.w - 1, Math.round(box.x1)), y1: Math.min(p.h - 1, Math.round(box.y1)) };
    } else { const got = all(p, wide); if (got) b = got[0]; }
    if (!b) return null;
    k = clamp((b.y1 - b.y0) / 110, k, 5); v = wave(p, b, k);
    if (!v) return null;
    if (!box) { const q = stretch(p, b, v, k); if (q.x0 !== b.x0 || q.x1 !== b.x1) { b = q; v = wave(p, b, k) || v; } }
    const W = v.W, time = clock(p, b, k); let seconds = time ? time.perPixel * W : null;
    if (seconds && (seconds < 5 || seconds > 1500)) seconds = null;
    let edges = [0, ...v.lines.filter((x) => x > W * 0.012 && x < W * 0.988), W], lined = edges.length > 2;
    const close = Math.max(4, W * 0.006); edges = edges.filter((x, i) => !i || i === edges.length - 1 || x - edges[i - 1] >= close);
    if (!lined) edges = [0, ...cutUp(v.level, seconds).map((x) => x * W), W];
    const secs = edges.slice(0, -1).map((a, i) => {
      const z = edges[i + 1], l = [...v.level.slice(Math.round(a), Math.round(z))].filter((x) => x === x), t = Math.max(1, Math.floor(l.length * 0.3));
      return { a: a / W, z: z / W, m: mean(l), f: mean(l.slice(0, t)), b: mean(l.slice(-t)) };
    });
    const own = guess(secs), print1 = lined ? names(p, b, v, edges, own) : [], lanes = lined ? stems(p, b, k, edges, v.heads) : [];
    secs.forEach((s, i) => { const g = print1[i]; s.name = g ? g.w : null; s.tag = g ? SECTIONS[g.w] : own[i]; s.sure = !!g && g.f > 0.6; });
    secs.forEach((s, i) => { s.off = lanes.length ? PARTS.filter((q) => { const l = lanes.filter((x) => x.part === q); return l.length && !l.some((x) => x.plays[i]); }) : null; });
    return { box: b, seconds, secs, lined, lanes: lanes.map((l) => ({ part: l.part, y0: l.y0, y1: l.y1, plays: l.plays, much: l.much })), clock: time };
  }
  function crop(p, r) {
    const x0 = clamp(Math.round(r.x0), 0, p.w - 1), y0 = clamp(Math.round(r.y0), 0, p.h - 1), w = clamp(Math.round(r.x1) - x0 + 1, 1, p.w - x0), h = clamp(Math.round(r.y1) - y0 + 1, 1, p.h - y0), d = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) d.set(p.d.subarray(((y + y0) * p.w + x0) * 4, ((y + y0) * p.w + x0 + w) * 4), y * w * 4);
    return { w, h, d };
  }
  /** A panel's ends can be hidden by rounded corners or by the play position at its start. */
  function stretch(p, b, v, k) {
    const q = Object.assign({}, b), H = b.y1 - b.y0, at = (x, f) => (Math.round(b.y0 + H * f) * p.w + x) * 4, out = (Math.max(0, b.y0 - Math.round(4 * k)) * p.w + Math.min(p.w - 1, b.x0 + Math.round(12 * k))) * 4, same = (x, c) => x >= 0 && x < p.w && [0.05, 0.93].every((f) => farFrom(p.d, at(x, f), c) < Math.min(60, farFrom(p.d, out, c) * 0.5)), most = Math.round(8 * k);
    const L = v.col[Math.min(4, v.W - 1)], R = v.col[Math.max(0, v.W - 5)];
    for (let n = 0; n < most && !same(q.x0, L); n++) q.x0++;
    for (let n = 0; n < most && !same(q.x1, R); n++) q.x1--;
    for (let n = 0; n < most * 2 && same(q.x0 - 1, L); n++) q.x0--;
    for (let n = 0; n < most * 2 && same(q.x1 + 1, R); n++) q.x1++;
    const above = (x) => (Math.max(0, b.y0 - Math.round(4 * k)) * p.w + x) * 4; // the play position stands on the very first moment
    let n = 0; while (n < 4 * k && q.x0 - n - 1 > 0 && far(p.d, above(q.x0 - n - 1), at(q.x0 - n - 1, 0.05)) < 60 && far(p.d, above(q.x0 - n - 1), above(Math.max(0, q.x0 - Math.round(12 * k)))) > 90) n++;
    if (n && n < 4 * k) q.x0 -= Math.floor(n / 2);
    return q;
  }
  /** The rectangle that looks most like a waveform. */
  function pick(p, list, k, whole) {
    let best = null; const seen = [];
    for (const b of list) { if (b.x1 - b.x0 < (b.y1 - b.y0) * 1.6 || (!whole && b.y1 - b.y0 > p.h * 0.85) || seen.some((q) => Math.abs(q.x0 - b.x0) + Math.abs(q.x1 - b.x1) < 8 * k && Math.abs(q.y0 - b.y0) + Math.abs(q.y1 - b.y1) < 3)) continue; seen.push(b); const v = wave(p, b, k), s = likeWave(v, b); if (s > 0 && (!best || s > best[2] * 1.03 || (s > best[2] * 0.97 && b.x1 - b.x0 > best[0].x1 - best[0].x0)) && plain(p, b, v) > 0.5) best = [b, v, s]; }
    return best;
  }

  MG.picture = { pixels, read, SECTIONS, PARTS };
})();
