/* The little screen next to an effect for words and zooms: a word, or a picture, that moves the way the sound goes and lands
   when it lands. The recipes in fx-more.js say which move belongs to them and note the moments (beats) at which something happens. */
(function () {
  'use strict';
  const MG = window.MG, { esc } = MG.ui, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, p) => a + (b - a) * p, smooth = (p) => { p = clamp(p); return p * p * (3 - 2 * p); };
  const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const luck = (i, j = 0) => { const x = Math.sin(i * 127.1 + j * 311.7 + 7) * 43758.5453; return x - Math.floor(x); }; // the same letter always takes the same way
  const spring = (t, hz = 5, fade = 0.11) => Math.exp(-t / fade) * Math.cos(6.283 * hz * t);
  /** Which beat a letter belongs to: the letters share them out evenly. */
  const turnOf = (c, i) => c.B[Math.min(c.B.length - 1, Math.round((i / Math.max(1, c.n - 1)) * (c.B.length - 1)))] || [0, 0];
  const lastBeat = (c) => { let j = -1; while (j + 1 < c.B.length && c.B[j + 1][0] <= c.t) j++; return j; };

  // Each move gets c: t (now), L (its key moment), T (how long it goes on), n (letters), B (beats: [second, side]).
  // It returns w, the whole word, and l(i), each letter: x, y (1 = the width and height of the screen), s, sx, sy (size), r (turns), o (how visible), b (blur), ch (another letter);
  // p, the picture behind: s, x, y; and draw, how much of the line is drawn.
  const from = (x, y) => (c) => { const q = Math.pow(1 - clamp(c.t / c.L), 1.7); return { w: { x: x * q, y: y * q } }; };
  const zoom = (fn, word = true) => (c) => { const p = fn(c); return { p, w: word ? p : null }; }; // the word gets closer with the picture, except where the picture starts over and over
  const MOVES = {
    left: from(-1.1, 0), right: from(1.1, 0), below: from(0, 1),
    above: (c) => (c.t < c.L ? { w: { y: -1 * (1 - Math.pow(c.t / c.L, 1.7)) } } : { w: { sy: 1 - 0.16 * spring(c.t - c.L) } }),
    random: (c) => ({ l: (i) => { const j = Math.floor(luck(i, 3) * c.B.length) % c.B.length, [at] = c.B[j], side = c.B[j][1] || 1, q = Math.pow(1 - clamp((c.t - at + 0.3) / 0.3), 1.6); return { x: side * 1.1 * q, y: (luck(i, 1) - 0.5) * 2 * q, r: (luck(i, 2) - 0.5) * 0.8 * q, o: c.t < at - 0.3 ? 0 : 1 }; } }),
    across: (c) => ({ w: { x: mix(-1.15, 1.15, clamp(c.t / c.T)) } }),
    out: (c) => ({ w: { x: 1.2 * Math.pow(clamp(c.t / (c.T * 0.6)), 1.5) } }),
    split: (c) => { const q = 0.75 * Math.pow(clamp((c.t - c.L) / (c.T * 0.65)), 0.8); return { l: (i) => ({ x: i < c.n / 2 ? -q : q }) }; },
    join: (c) => { const q = 0.75 * Math.pow(1 - clamp(c.t / c.L), 1.5); return { l: (i) => ({ x: i < c.n / 2 ? -q : q }), w: { s: c.t > c.L ? 1 + 0.08 * spring(c.t - c.L) : 1 } }; },
    pop: (c) => ({ w: c.t < c.L ? { s: smooth(c.t / c.L) * 0.6, o: smooth(c.t / c.L) } : { s: 1 + 0.32 * spring(c.t - c.L, 7, 0.07) } }),
    bounce: (c) => { const j = lastBeat(c); if (j < 0) return { w: { y: -1 + Math.pow(c.t / c.L, 2) } }; const a = c.B[j][0], b = c.B[j + 1] ? c.B[j + 1][0] : a, u = b > a ? (c.t - a) / (b - a) : 1; return { w: { y: -Math.min(0.55, 5 * (b - a) * (b - a)) * 4 * u * (1 - clamp(u)), sy: 1 - 0.12 * Math.exp(-(c.t - a) / 0.03) } }; },
    spin: (c) => { const q = 1 - clamp(c.t / c.L); return { w: { r: -c.B.length * q * q, s: 0.25 + 0.75 * smooth(1 - q), o: smooth(c.t / 0.1) } }; },
    shake: (c) => { const j = lastBeat(c), g = 1 - clamp(c.t / c.T); return { w: { x: j < 0 || g <= 0 ? 0 : 0.045 * c.B[j][1] * Math.sqrt(g), r: j < 0 ? 0 : 0.012 * c.B[j][1] * g } }; },
    stretch: (c) => ({ w: c.t < c.L ? { sx: 1 + 0.75 * Math.pow(c.t / c.L, 1.4), sy: 1 - 0.3 * Math.pow(c.t / c.L, 1.4) } : { sx: 1 + 0.4 * spring(c.t - c.L, 8, 0.1), sy: 1 - 0.2 * spring(c.t - c.L, 8, 0.1) } }),
    stamp: (c) => ({ w: c.t < c.L ? { s: mix(2.6, 1, Math.pow(c.t / c.L, 2)), o: clamp(c.t / c.L) } : { y: 0.05 * spring(c.t - c.L, 14, 0.05), r: -0.012 } }),
    letters: (c) => ({ l: (i) => { const d = c.t - turnOf(c, i)[0]; return d < 0 ? { o: 0 } : { y: -0.1 * Math.exp(-d / 0.05), s: 1 + 0.25 * Math.exp(-d / 0.05) }; } }),
    words: (c) => { const j = lastBeat(c); return j < 0 ? { w: { o: 0 } } : { word: j, w: { s: 1 + 0.3 * Math.exp(-(c.t - c.B[j][0]) / 0.05) } }; },
    wave: (c) => ({ l: (i) => ({ y: -0.24 * Math.exp(-Math.pow((c.t - turnOf(c, i)[0]) / (c.T * 0.11), 2)) }) }),
    fall: (c) => ({ l: (i) => { const j = Math.floor(luck(i, 5) * c.B.length) % c.B.length, d = c.t - c.B[j][0]; return d < 0 ? {} : { y: 1.1 * Math.pow(d / Math.min(0.24, c.T * 0.22), 2), r: (luck(i, 2) - 0.5) * 0.5 * d * 4 }; } }),
    scramble: (c) => ({ l: (i) => { const [at] = turnOf(c, i), d = c.t - at; return d < 0 ? { ch: 'ABCDEFGHKLMNPRSTUVXYZ0123456789#%&'[Math.floor(luck(i, Math.floor(c.t * 22)) * 34)], o: 0.45 } : { s: 1 + 0.2 * Math.exp(-d / 0.05) }; } }),
    glitch: (c) => { if (c.t >= c.L) return { w: { x: 0.02 * spring(c.t - c.L, 20, 0.03) } }; const j = lastBeat(c), k = Math.floor(c.t * 45); return j < 0 || c.t - c.B[j][0] > 0.09 ? { w: { o: 0 } } : { w: { x: (luck(k) - 0.5) * 0.24, sx: 1 + (luck(k, 1) - 0.5) * 0.5, o: 0.4 + 0.6 * luck(k, 2) }, l: (i) => ({ y: luck(i, k) > 0.7 ? (luck(i, k + 1) - 0.5) * 0.4 : 0 }) }; },
    count: (c) => ({ text: Math.round(25000 * Math.pow(clamp(c.t / c.L), 1.7)).toLocaleString('en-US'), w: { s: c.t < c.L ? 1 : 1 + 0.18 * spring(c.t - c.L, 5, 0.09) } }),
    under: (c) => ({ line: 'M8 80Q50 74 92 79', draw: c.t / (c.T * 0.94) }), circle: (c) => ({ line: 'M70 20C30 8 2 30 5 52C9 88 60 96 86 74C106 54 88 20 44 18', draw: c.t / c.T }),
    cross: (c) => ({ line: 'M12 24L88 78|M88 22L12 80', draw: c.t < c.T * 0.5 ? c.t / (c.T * 0.4) / 2 : 0.5 + (c.t - c.T * 0.52) / (c.T * 0.4) / 2 }), high: (c) => ({ mark: clamp(c.t / c.T) }),
    wipe: (c) => ({ clip: smooth(c.t / (c.T * 0.92)) }), fade: (c) => ({ w: { o: smooth(c.t / c.L), b: 6 * (1 - smooth(c.t / c.L)) } }),
    gather: (c) => ({ l: (i) => { const d = Math.pow(1 - clamp(c.t / c.L), 1.6); return { x: (luck(i, 7) - 0.5) * 1.5 * d, y: (luck(i, 9) - 0.5) * 1.3 * d, r: (luck(i, 4) - 0.5) * 1.5 * d, s: 1 - 0.6 * d, o: 1 - 0.75 * d }; }, w: c.t < c.L ? null : { s: 1 + 0.05 * spring(c.t - c.L, 8, 0.09) } }),
    glow: (c) => ({ l: (i) => { const d = (c.t / (c.T * 0.75)) * 1.3 - 0.15 - i / Math.max(1, c.n - 1); return { o: 0.3 + 0.7 * smooth(d * 3 + 0.5), glow: Math.exp(-Math.pow(d / 0.16, 2)) }; } }),
    flicker: (c) => { const j = lastBeat(c), on = j >= 0 && (c.t >= c.L || c.t - c.B[j][0] < 0.05); return { w: { o: on ? 1 : 0.14 }, glowAll: on ? 0.7 : 0 }; },
    dust: (c) => ({ l: (i) => { const d = clamp((c.t / (c.T * 0.8) - (0.35 * i) / Math.max(1, c.n - 1)) / 0.65), e = d * d; return { x: 0.6 * e * (0.6 + luck(i)), y: -0.45 * e * (0.3 + luck(i, 1)) + 0.1 * Math.sin(9 * d + i) * d, r: 0.3 * e * (luck(i, 2) - 0.3), o: 1 - d, b: 7 * d, s: 1 - 0.3 * d }; } }),
    // the picture moves
    zin: zoom((c) => ({ s: c.t < c.L ? 1 + 0.7 * Math.pow(c.t / c.L, 3) : 1.7 + 0.06 * spring(c.t - c.L, 9, 0.06) })),
    zout: zoom((c) => ({ s: 1 + 0.8 * Math.pow(1 - clamp(c.t / (c.T * 0.55)), 3) })),
    zsteps: zoom((c) => { const j = lastBeat(c), m = c.B.length, d = j < 0 ? 0 : c.t - c.B[j][0]; return { s: 1 + (0.8 * (j + 1)) / m + (j < 0 ? 0 : 0.07 * spring(d, 9, 0.05)) }; }),
    zshake: zoom((c) => { const d = c.t - c.L, k = Math.floor(c.t * 40), g = d < 0 ? 0 : 0.035 * Math.exp(-d / (c.T * 0.3)); return { s: d < 0 ? 1 + 0.7 * Math.pow(c.t / c.L, 3) : 1.7, x: g * (luck(k) - 0.5) * 2, y: g * (luck(k, 1) - 0.5) * 3 }; }),
    zslow: zoom((c) => ({ s: 1 + 0.7 * smooth(clamp(c.t / c.L) * 0.5) * 2 * 0.98 })), zslowout: zoom((c) => ({ s: 1 + 0.7 * Math.pow(1 - clamp(c.t / c.T), 1.5) })),
    zthrough: zoom((c) => { const j = lastBeat(c), a = j < 0 ? 0 : c.B[j][0], b = c.B[j + 1] ? c.B[j + 1][0] : a + 0.3, u = clamp((c.t - a) / Math.max(0.05, b - a)); return { s: j >= c.B.length - 1 ? 1 + 0.5 * Math.exp(-(c.t - a) / 0.1) : 1 + 1.5 * u * u }; }, false),
    zmap: zoom((c) => ({ s: c.t < c.L ? 0.1 * Math.pow(10, smooth(c.t / c.L)) : 1 + 0.05 * spring(c.t - c.L, 6, 0.08) })),
    zvertigo: (c) => ({ p: { s: 1 + 0.9 * smooth(c.t / c.L) }, w: { s: 1 - 0.3 * smooth(c.t / c.L) } }),
    zendless: zoom((c) => { const j = lastBeat(c), a = j < 0 ? 0 : c.B[j][0], b = c.B[j + 1] ? c.B[j + 1][0] : c.T; return { s: Math.pow(2, clamp((c.t - a) / Math.max(0.1, b - a))) }; }, false),
  };

  // a view with something in the middle to get closer to
  const VIEW = '<svg class="st-p" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path fill="#232326" d="M-80-45h320v180H-80z"/><circle cx="117" cy="26" r="7.5" fill="#ff9d3c"/><path fill="#36363b" d="M-80 70l40-22 26 14 30-28 26 14 40-26 30 26 36-14 44 22 50-14v90H-80z"/><path fill="#2a2a2e" d="M-80 78q60-16 110-8t100-2 110 8v70H-80z"/><g stroke="#4a4a50" stroke-width=".7" fill="none"><path d="M20 12h120v66H20z"/><path d="M50 28.5h60v33H50z"/></g></svg>';
  const letters = (text) => [...text].map((ch) => `<span>${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('');
  /** The screen for this kind of effect, or nothing if it isn't about something that moves. */
  const html = (kind, text) => (!kind.move ? '' : `<button class="fxp-m" data-a="play" data-move="${kind.move}" aria-label="Play, and see it move" title="Play">${kind.move[0] === 'z' ? VIEW : ''}<span class="st-w" style="--n:${Math.max(4, [...text].length)}"><i class="st-h"></i><span class="st-t">${letters(text)}</span><svg class="st-l" aria-hidden="true"><path pathLength="1" d=""/><path pathLength="1" d=""/></svg></span></button>`);
  const put = (e, q, W, H) => { e.style.transform = q ? `translate(${((q.x || 0) * W).toFixed(1)}px,${((q.y || 0) * H).toFixed(1)}px) rotate(${(q.r || 0).toFixed(3)}turn) scale(${((q.s == null ? 1 : q.s) * (q.sx || 1)).toFixed(3)},${((q.s == null ? 1 : q.s) * (q.sy || 1)).toFixed(3)})` : ''; e.style.opacity = q && q.o != null ? q.o : ''; e.style.filter = q && q.b > 0.05 ? `blur(${q.b.toFixed(1)}px)` : ''; };
  const parts = (box) => ({ word: box.querySelector('.st-w'), text: box.querySelector('.st-t'), view: box.querySelector('.st-p'), line: [...box.querySelectorAll('.st-l path')], mark: box.querySelector('.st-h') });
  /** Pen strokes, one after the other. They are written on a sheet of 100 × 100 and stretched to the size of the word. */
  function pen(paths, strokes, draw) {
    const { width, height } = getComputedStyle(paths[0].ownerSVGElement), w = parseFloat(width) / 100, h = parseFloat(height) / 100;
    strokes.forEach((s, i) => {
      let n = 0; const d = s.replace(/[\d.]+/g, (x) => (x * (n++ % 2 ? h : w)).toFixed(1)), p = clamp(draw * strokes.length - i);
      if (paths[i].getAttribute('d') !== d) paths[i].setAttribute('d', d); paths[i].style.strokeDashoffset = 1 - p; paths[i].style.visibility = p ? '' : 'hidden';
    });
  }
  /** Everything back in its place. */
  function rest(box, text) {
    if (!box || !box.dataset.on) return; delete box.dataset.on; const e = parts(box);
    if (box.dataset.other) { delete box.dataset.other; e.text.innerHTML = letters(text); }
    [...e.text.children].forEach((s, i) => { put(s); s.style.textShadow = ''; const ch = [...text][i]; if (ch && ch !== ' ' && s.textContent !== ch) s.textContent = ch; });
    put(e.word); e.text.style.clipPath = e.text.style.textShadow = ''; if (e.view) e.view.style.transform = ''; e.line.forEach((p) => p.setAttribute('d', '')); e.mark.style.transform = '';
  }
  /** Shows the moment `t` of the finished effect x. */
  function show(box, text, x, t) {
    if (!box || still.matches || !MOVES[box.dataset.move]) return;
    const e = parts(box), all = [...text], c = { t, L: Math.max(0.03, x.lead || (x.beats[0] && x.beats[0][0]) || 0.03), T: x.long || x.sec, n: all.length, B: x.beats.length ? x.beats : [[x.lead || 0, 0]] }, m = MOVES[box.dataset.move](c), W = box.clientWidth, H = box.clientHeight;
    box.dataset.on = 1;
    const other = m.text != null ? m.text : m.word != null ? text.trim().split(/\s+/)[m.word % text.trim().split(/\s+/).length] : null;
    if (other != null) { if (box.dataset.other !== other) { box.dataset.other = other; e.text.innerHTML = letters(other); } } else [...e.text.children].forEach((s, i) => { const q = m.l ? m.l(i) : null; put(s, q, W, H); s.style.textShadow = q && q.glow > 0.03 ? `0 0 ${(16 * q.glow).toFixed(0)}px rgba(255, 190, 110, ${q.glow.toFixed(2)})` : ''; const ch = q && q.ch && all[i] !== ' ' ? q.ch : all[i]; if (ch !== ' ' && s.textContent !== ch) s.textContent = ch; });
    put(e.word, m.w, W, H); e.text.style.clipPath = m.clip != null ? `inset(-20% ${(100 - 100 * m.clip).toFixed(1)}% -20% 0)` : ''; e.text.style.textShadow = m.glowAll ? `0 0 18px rgba(255, 157, 60, ${m.glowAll})` : '';
    if (e.view && m.p) e.view.style.transform = `translate(${((m.p.x || 0) * W).toFixed(1)}px,${((m.p.y || 0) * H).toFixed(1)}px) scale(${m.p.s.toFixed(3)})`;
    if (m.line) pen(e.line, m.line.split('|'), clamp(m.draw)); e.mark.style.transform = m.mark != null ? `scaleX(${m.mark.toFixed(3)})` : '';
  }
  MG.stage = { html, show, rest, MOVES };
})();
