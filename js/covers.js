/* Sleeves: the artwork of every track, drawn from the notes of its own tune.
   A cover never uses a stock picture. The first phrase of the melody (its motif) sets where the shapes go, how long
   and how high they are; the kind of music picks the colours and the family of shapes. */
(function () {
  'use strict';
  const MG = window.MG;
  const CH = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';

  // ------------------------------------------------------------------ motif: the tune's first phrase as a short text
  /** Up to 14 notes, three characters each: start and length in 16th notes, height in semitones. */
  function motifOf(song) {
    let line = (song.line || []).filter((n) => n.d > 0).slice().sort((a, b) => a.b - b.b);
    if (line.length < 4) {
      const pick = ['melody', 'chords', 'bass', 'extras'].map((p) => song.events.filter((e) => e.part === p && e.m && e.d > 0)).find((x) => x.length > 3) || [];
      line = pick.slice().sort((a, b) => a.t - b.t).map((e) => ({ b: e.t / song.beatSec, d: e.d / song.beatSec, m: e.m }));
    }
    if (!line.length) return '';
    // the phrase starts where the tune first settles in: skip a lonely opening note
    let at = 0;
    while (at < line.length - 5 && line[at + 1].b - line[at].b > 6) at++;
    const b0 = line[at].b, take = line.slice(at).filter((n) => n.b < b0 + 15.9).slice(0, 14);
    const lo = Math.min(...take.map((n) => n.m));
    return take.map((n) => CH[Math.min(63, Math.round((n.b - b0) * 4))] + CH[Math.max(1, Math.min(35, Math.round(n.d * 4)))] + CH[Math.min(35, Math.round(n.m - lo))]).join('');
  }
  function notesOf(motif, seed) {
    const out = [];
    for (let i = 0; i + 2 < (motif || '').length; i += 3) out.push({ s: CH.indexOf(motif[i]), d: CH.indexOf(motif[i + 1]), m: CH.indexOf(motif[i + 2]) });
    if (out.length < 3) { // no tune to draw: make up a small one from the track number
      const r = new MG.RNG(seed || 1, 'motif'); out.length = 0;
      for (let s = 0, m = 5; s < 30; ) { const d = r.pick([2, 2, 4, 4, 6]); out.push({ s, d, m }); s += d; m = Math.max(0, Math.min(12, m + r.pick([-3, -2, 2, 3, 5, -5]))); }
    }
    const end = Math.max(...out.map((n) => n.s + n.d)), hi = Math.max(1, ...out.map((n) => n.m)), rows = [...new Set(out.map((n) => n.m))].sort((a, b) => a - b), long = Math.max(...out.map((n) => n.d));
    let top = 0;
    out.forEach((n, i) => { if (n.m > out[top].m || (n.m === out[top].m && n.d > out[top].d)) top = i; });
    return out.map((n, i) => ({ x: n.s / end, w: n.d / end, p: n.m / hi, k: rows.indexOf(n.m), rows: rows.length, l: n.d / long, m: n.m, i, top: i === top, up: i ? Math.sign(n.m - out[i - 1].m) : 0, jump: i ? Math.abs(n.m - out[i - 1].m) : 0 }));
  }

  // ------------------------------------------------------------------ colours: [ground, ink, accent] sets for each kind of music
  const INKS = {
    action: ['F03A1D 15110F FFE2AE', '15110F F03A1D FFF3E0', 'F6C400 15110F E2331A', '1F2A44 FF5A2B F7F1E3'],
    launch: ['E5352B FFE9D6 1A1A1A', 'FF6B2C 1A1A1A FFF1DE', 'FFC928 1A1A1A E5352B'],
    upbeat: ['FFC53A E0452B FFF4DC', 'FF7E5F FFF1E0 1F5C57', '3FA7D6 FFE27A F25C3B'],
    chill: ['C9B8E8 3B2F63 F6E7D8', '8FB3C9 F8EBDC E78B62', 'B9C7A6 4A3A54 FBF3E4'],
    epic: ['1E3A34 E9B44C F3E9D2', '14213D FCA311 E9E4D8', '5A1524 E9C46A F6E8D5'],
    cinematic: ['1D2B4F F2D7B6 E4572E', '2A2E35 A9C6D9 E8E3D8', '3D1F2B E8A27C F4E6D4', '12444A F0C987 F6EEDD', 'D9D2C3 2B2F3A C8472F'],
    travel: ['19A59A FFE08A FF6B4A', 'F4A259 2A4B5F FFF2DC', '2B6CB0 FFD166 FFF7E6'],
    suspense: ['1B1B20 D7263D 8A97A1', '26313B C9D6D5 E2504A', '2E1F3A 9FD0C7 E8E0D0'],
    afro: ['F26B21 14532D FFD23F', '14532D FFD23F F26B21', 'C8102E FFD23F 123524'],
    hiphop: ['1B1B1B FFD400 F4F0E6', '6B2737 F3C98B F6EFE3', '2C3E73 F3B61F F5EDE0'],
    corporate: ['DCE9F5 1B4B91 F25F3A', '1B4B91 F5F0E4 FFB238', 'EAE4D6 226F68 F08A4B'],
    talking: ['F0E6D8 4C6B5B D98E5F', '4C6B5B F3E9D8 E9B872', 'E7C9A9 5B4636 FDF6EA'],
    tech: ['0B3B6F 7CE3FF FFFFFF', 'E8EEF2 0B3B6F FF5A36', '101820 5CF2C2 EAF6F2'],
    realestate: ['D9CBB5 2F3E38 B4763B', '2F3E38 E8DCC5 C88B4A', 'EDE7DC 5F736F C9A26B'],
    wedding: ['F6D5D8 9C2F4B FFF8F2', 'FBF1E6 B5838D 6D6875', 'A3B5A2 FFF6EC C9607A'],
    fitness: ['D6F23C 141414 F2542D', '141414 FF4D2E F5F5F0', '2D3BFF F5F5F0 D6F23C'],
    food: ['F7D774 B3361E 2F6B4F', '2F6B4F F7E7C1 E8663C', 'E8663C FFF0D4 5B2A1A'],
    fashion: ['E8B4CF 1C1C1C C81E5A', '1C1C1C F0EAE2 C81E5A', 'F3EDE4 1C1C1C 3557FF'],
    gaming: ['3B1E8F 49F2B6 FF4F9A', '0E1330 FFDD4A 3EC5FF', 'FF4F5E 1B1464 7DF9FF'],
    docu: ['2F5D3A E9E2C6 E6A24A', 'C7B78E 2C4A3E B7502B', '3B5E73 F0E6CC E6A24A'],
    podcast: ['121417 F2EDE4 E0372B', 'E0372B 121417 F5EFE2', '22262C D2A85A F2EDE4', 'DAD2C4 1B1E22 C8372D', '0F2A3A F2C14E EEF2F0'],
    kids: ['4FB3F0 FFD93B FF5E57', 'FFD93B 2B6FD6 FF5E57', '7ED09E FFF7D1 E94F8A'],
  };
  const SHAPES = {
    action: 'rays slats peaks stripes roll grid', launch: 'slats rays roll peaks', upbeat: 'discs tiles skyline petals', chill: 'waves hills rings discs', epic: 'peaks rays skyline hills', cinematic: 'hills dial peaks rings stripes keys waves discs',
    travel: 'hills waves petals tiles', suspense: 'dial stripes slats rings', afro: 'tiles weave slats grid', hiphop: 'rings grid roll keys', corporate: 'tiles skyline grid roll',
    talking: 'keys discs roll waves', tech: 'grid roll dial tiles', realestate: 'skyline stripes tiles keys', wedding: 'petals discs hills waves', fitness: 'slats rays skyline grid',
    food: 'tiles discs petals keys', fashion: 'stripes slats rings keys', gaming: 'grid roll rays skyline', docu: 'hills petals dial waves', kids: 'discs petals tiles skyline', podcast: 'dial stripes keys slats peaks rings petals rays grid waves skyline roll',
  };
  /** [ground, ink, accent] of a track. */
  function colours(style, flavor, seed) {
    const list = INKS[style] || INKS.upbeat, c = list[((flavor || 0) + ((seed || 0) % 7 < 2 ? 1 : 0)) % list.length].split(' ').map((x) => '#' + x);
    return (seed || 0) % 5 === 3 ? [c[1], c[0], c[2]] : c;
  }

  // ------------------------------------------------------------------ the shapes
  // Everything is drawn on a 100 x 100 sheet, in the area below T (sleeves with a title on them keep the top free).
  const n1 = (x) => Math.round(x * 10) / 10;
  const rect = (x, y, w, h, c, more) => `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" fill="${c}"${more || ''}/>`;
  const disc = (x, y, r, c) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}" fill="${c}"/>`;
  const path = (d, c) => `<path d="${d}" fill="${c}"/>`;
  const DRAW = {
    /** the score itself, as thick bars */
    roll(N, [, ink, hot], T) {
      const rows = T ? 4 : 6, have = N[0].rows, h = (100 - T - 14) / rows, row = (n) => (have <= rows ? n.k + Math.floor((rows - have) / 2) : Math.round((n.k / (have - 1)) * (rows - 1)));
      return N.map((n) => rect(7 + n.x * 86, 93 - (row(n) + 1) * h, Math.max(5, n.w * 86 - 1.6), h - 1.8, n.top ? hot : ink)).join('');
    },
    discs(N, [ground, ink, hot], T) {
      const H = 100 - T, list = N.slice(0, 8), k = list.length;
      return list.map((n, i) => [n.l, `<circle cx="${n1(12 + (i / Math.max(1, k - 1)) * 76)}" cy="${n1(88 - n.p * (H - 26))}" r="${n1((6 + n.l * 15) * (0.6 + 0.4 * (H / 100)))}" fill="${n.top ? hot : ink}" stroke="${ground}" stroke-width="2"/>`]).sort((a, b) => b[0] - a[0]).map((x) => x[1]).join('');
    },
    /** a skyline: each note is a tower */
    skyline(N, [, ink, hot], T) {
      const list = N.slice(0, 10), sum = list.reduce((a, n) => a + Math.sqrt(n.w), 0); let x = 6, s = '';
      for (const n of list) { const w = (Math.sqrt(n.w) / sum) * 88, h = 14 + n.p * (100 - T - 24); s += rect(x, 100 - h, w - 1.6, h, n.top ? hot : ink); x += w; }
      return s;
    },
    /** quarter circles that turn with the tune */
    tiles(N, [, ink, hot], T) {
      const cols = 4, rows = T ? 2 : 4, c = 100 / cols, y0 = 100 - rows * c; let s = '';
      for (let i = 0; i < cols * rows; i++) {
        const n = N[i % N.length], x = (i % cols) * c, y = y0 + Math.floor(i / cols) * c, f = n.top ? hot : n.k % 3 === 1 ? hot : ink, turn = (n.up + 1 + (n.k % 2) * 2 + i) % 4;
        if (n.jump === 0 && n.i) s += disc(x + c / 2, y + c / 2, c / 2, f);
        else if (n.jump > 4) s += path(`M${x} ${y + c / 2}a${c / 2} ${c / 2} 0 0 ${turn % 2} ${c} 0z`, f) + (turn > 1 ? rect(x, y + (turn % 2 ? c / 2 : 0), c, c / 2, n.k % 2 ? ink : hot) : '');
        else { const p = [[x, y, x + c, y, x, y + c, 1], [x + c, y, x + c, y + c, x, y, 1], [x + c, y + c, x, y + c, x + c, y, 1], [x, y + c, x, y, x + c, y + c, 1]][turn]; s += path(`M${p[0]} ${p[1]}L${p[2]} ${p[3]}A${c} ${c} 0 0 ${p[6]} ${p[4]} ${p[5]}Z`, f); }
      }
      return s;
    },
    /** a sunburst: how wide is how long, how far is how high */
    rays(N, [, ink, hot], T, r) {
      const left = r.chance(0.5), cx = left ? 0 : 100, cy = 100, list = N.slice(0, 12), sum = list.reduce((a, n) => a + n.w, 0), R = T ? 92 : 128; let a = 0, s = '';
      list.forEach((n, i) => {
        const da = (n.w / sum) * (Math.PI / 2), l = R * (0.45 + 0.55 * n.p), p = (t) => { const x = Math.cos(t) * l; return `${n1(left ? cx + x : cx - x)} ${n1(cy - Math.sin(t) * l * (T ? 0.72 : 1))}`; };
        if (i % 2 === 0 || n.top) s += path(`M${cx} ${cy}L${p(a)}L${p(a + da)}Z`, n.top ? hot : ink);
        a += da;
      });
      return s;
    },
    /** a landscape whose horizon is the tune */
    hills(N, [, ink, hot], T) {
      const H = 100 - T, big = N.reduce((a, n) => (n.l > a.l ? n : a), N[0]), pts = N.filter((n, i) => i % 2 === 0 || n.top).slice(0, 8), Y = (n) => 90 - n.p * H * 0.5;
      let d = `M-2 102V${n1(Y(pts[0]))}`, px = -2, py = Y(pts[0]);
      pts.concat([{ x: 1.04, p: pts[pts.length - 1].p * 0.6 }]).forEach((n) => { const x = n.x * 100, y = Y(n), m = (px + x) / 2; d += `C${n1(m)} ${n1(py)} ${n1(m)} ${n1(y)} ${n1(x)} ${n1(y)}`; px = x; py = y; });
      const R = (9 + big.l * 9) * (T ? 0.8 : 1.15);
      return disc(18 + ((big.x * 100 + 30) % 64), T + H * 0.3, R, hot) + path(d + 'V102Z', ink);
    },
    /** grooves of a record, each as long as its note */
    rings(N, [, ink, hot], T, r) {
      const list = N.slice(0, 7), cx = 50, cy = T ? 100 : 50, step = (T ? 58 : 46) / list.length, a0 = r.range(0, 360); let s = '';
      list.forEach((n, i) => {
        const R = 46 * (T ? 1.26 : 1) - i * step, c = 2 * Math.PI * R, on = 0.28 + 0.64 * n.p;
        s += `<circle cx="${cx}" cy="${cy}" r="${n1(R - step * 0.3)}" fill="none" stroke="${n.top ? hot : ink}" stroke-width="${n1(step * (0.36 + 0.4 * n.l))}" stroke-dasharray="${n1(c * on)} ${n1(c)}" transform="rotate(${Math.round(a0 + n.x * 360)} ${cx} ${cy})"/>`;
      });
      return s;
    },
    /** beats on a step sequencer */
    grid(N, [, ink, hot], T) {
      const cols = 8, rows = T ? 5 : 8, c = 100 / (cols + 1), y0 = T ? 100 - (rows + 0.5) * c : c, on = new Map(); let s = '';
      N.forEach((n) => { const a = Math.round(n.x * 8 * 1.99) % 8, y = rows - 1 - Math.round(n.p * (rows - 1)), len = Math.max(1, Math.round(n.w * 16)); for (let k = 0; k < Math.min(len, 3); k++) if (a + k < 8) on.set((a + k) + ',' + y, n.top ? hot : ink); });
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const f = on.get(x + ',' + y); s += f ? rect((x + 0.58) * c, y0 + (y + 0.08) * c, c * 0.84, c * 0.84, f) : rect((x + 0.9) * c, y0 + (y + 0.4) * c, c * 0.2, c * 0.2, ink); }
      return s;
    },
    /** tall stripes that step up and down with the tune */
    stripes(N, [, ink, hot], T) {
      const list = N.slice(0, 9), sum = list.reduce((a, n) => a + n.w + 0.03, 0); let x = 0, s = '';
      list.forEach((n, i) => { const w = ((n.w + 0.03) / sum) * 100, y = T + (100 - T) * (0.12 + 0.62 * (1 - n.p)); s += rect(x, i % 2 ? T : y, w + 0.2, i % 2 ? y - T : 100 - y, n.top ? hot : ink); x += w; });
      return s;
    },
    /** a mountain for every long note */
    peaks(N, [, ink, hot], T) {
      const H = 100 - T;
      return N.filter((n) => n.l > 0.2).slice(0, 8).map((n) => ({ n, h: H * (0.3 + 0.56 * n.p), w: 15 + 24 * n.l })).sort((a, b) => b.h - a.h).map(({ n, h, w }, i) => { const x = 12 + n.x * 78; return path(`M${n1(x - w)} 101L${n1(x)} ${n1(101 - h)}L${n1(x + w)} 101Z`, i % 2 || n.top ? hot : ink); }).join('');
    },
    /** piano keys, pressed as far as each note is high */
    keys(N, [, ink, hot], T) {
      const k = 7, list = N.slice(0, k); while (list.length < k) list.push(N[list.length % N.length]);
      const w = 88 / k, H = 100 - T;
      return list.map((n, i) => rect(6 + i * w, T, w - 2.2, H * (0.34 + 0.52 * n.p), n.top ? hot : ink)).join('');
    },
    petals(N, [, ink, hot], T) {
      const cx = 50, cy = T ? 72 : 50, list = N.slice(0, 10), k = list.length, R = T ? 30 : 47;
      return list.map((n, i) => { const l = R * (0.52 + 0.48 * n.p), w = Math.min(15, (R * 2.4) / k) * (0.7 + 0.5 * n.l), a = Math.round((i / k) * 360); return `<path d="M0 0C${n1(w)} ${n1(-l * 0.35)} ${n1(w)} ${n1(-l * 0.75)} 0 ${n1(-l)}C${n1(-w)} ${n1(-l * 0.75)} ${n1(-w)} ${n1(-l * 0.35)} 0 0Z" transform="translate(${cx} ${cy}) rotate(${a})" fill="${n.top || i % 3 === 2 ? hot : ink}"/>`; }).join('') + disc(cx, cy, R * 0.13, hot);
    },
    waves(N, [, ink, hot], T) {
      const list = N.slice(0, 5), H = 100 - T, h = H / (list.length + 1); let s = '';
      list.forEach((n, i) => {
        const y = T + h * (i + 0.95), a = h * (0.35 + 0.75 * n.p), q = 100 / (1 + (n.k % 3) + 0.5), o = -n.x * q; let d = `M${n1(o - q)} ${n1(y)}`;
        for (let x = o - q; x < 104 + q; x += q) d += `q${n1(q / 4)} ${n1(-a)} ${n1(q / 2)} 0t${n1(q / 2)} 0`;
        s += `<path d="${d}" fill="none" stroke="${n.top ? hot : ink}" stroke-width="${n1(h * (0.3 + 0.28 * n.l))}"/>`;
      });
      return s;
    },
    /** diagonal bars, all pushing the same way */
    slats(N, [, ink, hot], T) {
      const list = N.slice(0, 9), k = list.length, w = 122 / k, H = 100 - T;
      return list.map((n, i) => { const x = -8 + i * w, h = H * (0.36 + 0.6 * n.p), t = w * 0.62, y = 101 - (H - h) * (i % 2) * 0.55, sh = h * 0.42; return path(`M${n1(x)} ${n1(y)}l${n1(sh)} ${n1(-h)}h${n1(t)}l${n1(-sh)} ${n1(h)}z`, n.top ? hot : ink); }).join('');
    },
    /** a clock: one mark per note around one big disc */
    dial(N, [, ink, hot], T) {
      const cx = 50, cy = T ? 104 : 50, R = T ? 34 : 19, list = N.slice(0, 14), k = list.length;
      return disc(cx, cy, R, hot) + list.map((n, i) => { const a = T ? -90 + ((i + 0.5) / k) * 180 : (i / k) * 360, l = (T ? 24 : 26) * (0.3 + 0.7 * n.p), w = Math.min(7, 150 / k * 0.42) * (0.55 + 0.45 * n.l); return `<rect x="${n1(-w / 2)}" y="${n1(-R - 4 - l)}" width="${n1(w)}" height="${n1(l)}" transform="translate(${cx} ${cy}) rotate(${n1(a)})" fill="${ink}"/>`; }).join('');
    },
    /** woven cloth: rows of triangles and bars */
    weave(N, [, ink, hot], T) {
      const rows = T ? 3 : 5, h = (100 - T) / rows; let s = '';
      for (let y = 0; y < rows; y++) {
        const n = N[(y * 2) % N.length], k = 3 + (n.k % 4), w = 100 / k, f = y % 2 ? hot : ink, y0 = T + y * h;
        for (let x = 0; x < k; x++) s += n.jump > 2 || y % 2 === 0 ? path(`M${n1(x * w)} ${n1(y0 + h * 0.92)}L${n1((x + 0.5) * w)} ${n1(y0 + h * 0.08)}L${n1((x + 1) * w)} ${n1(y0 + h * 0.92)}Z`, f) : rect(x * w + w * 0.12, y0 + h * 0.2, w * 0.76, h * 0.6, f);
      }
      return s;
    },
  };

  /** q: {style, flavor, seed, motif}. opts.top: share of the sheet kept free for a title. opts.bare: shapes only, no ground. */
  function art(q, opts = {}) {
    const N = notesOf(q.motif, q.seed), c = colours(q.style, q.flavor, q.seed), kinds = (SHAPES[q.style] || SHAPES.upbeat).split(' ');
    const kind = opts.kind || kinds[(q.flavor || 0) % kinds.length], T = opts.top || 0;
    return `<svg class="art" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${opts.bare ? '' : `<rect width="100" height="100" fill="${c[0]}"/>`}${DRAW[kind](N, c, T, new MG.RNG(q.seed || 1, 'sleeve'))}</svg>`;
  }
  const lum = (hex) => { const v = parseInt(hex.slice(1), 16); return [16, 8, 0].reduce((a, s, i) => { const x = ((v >> s) & 255) / 255; return a + [0.2126, 0.7152, 0.0722][i] * (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); }, 0); };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  /** The colour of a track that reads best on a dark or light page: used for its playhead and waveform. */
  function tint(q, page) {
    const c = colours(q.style, q.flavor, q.seed), ok = c.filter((x) => contrast(x, page) >= 3.2), sat = (h) => { const v = parseInt(h.slice(1), 16), r = [v >> 16, (v >> 8) & 255, v & 255]; return Math.max(...r) - Math.min(...r); };
    return ok.sort((a, b) => sat(b) - sat(a))[0] || '#F3F2EF';
  }
  /** Text colour for a title printed on a sleeve. */
  function title(q) { const [g, i, a] = colours(q.style, q.flavor, q.seed), best = [i, a, '#141414', '#FFFFFF'].map((x) => [contrast(x, g), x]); return (best.find((x) => x[0] >= 4.5) || best.sort((x, y) => y[0] - x[0])[0])[1]; }

  MG.cover = { art, motifOf, notesOf, colours, tint, title, KINDS: Object.keys(DRAW) };
})();
