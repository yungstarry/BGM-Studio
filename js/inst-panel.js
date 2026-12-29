/* Every instrument of the song by itself: a row for each, with its notes along the same time line as the waveform. One press
   turns it off, a slider makes it softer or louder, another button lets it be heard alone, and its name lights up while it
   plays, so an instrument that bothers you is easy to find. */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, ui = MG.ui, { esc, $, $$ } = ui, { icon } = MG, PARTS = M.PARTS;
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const GREY = '#6B6A68', SWELL = { swell2: 2, swell4: 4, swell8: 8 };

  /** c: the timeline it belongs to. {main, get song, mix, color, edit(fn)} */
  function panel(c) {
    let rows = [], drawn = '', held = null, late = 0; // held: the slider that is being moved. The music follows when it rests
    c.main.innerHTML = `<div class="ins-t"><p>Press a name to turn that instrument off, or move its slider to change how loud it is. Names light up while they play.</p><button class="en-auto" hidden>${icon('reset')}<span></span></button></div><div class="ins-l"></div>`;
    const list = $('.ins-l', c.main), all = $('.ins-t button', c.main);
    const isOff = (p, k) => c.mix.muted[p] || !!(c.mix.off[p] && c.mix.off[p].includes(k));

    const line = (i) => `<div class="ins" data-k="${i.key}"><button class="ins-n" data-k="${i.key}" tabindex="-1"><i></i><span>${esc(cap(i.name))}</span></button><b class="ins-v"></b><button class="ib ins-o" data-k="${i.key}" tabindex="-1">${icon('solo')}</button><div class="ins-g"><input type="range" min="0" max="${M.LOUDEST}" step="5" data-k="${i.key}" tabindex="-1" aria-label="${esc(cap(i.name))} volume"></div><div class="ins-w"><canvas></canvas></div></div>`;
    function show() {
      const had = MG.instruments.list(c.song), what = PARTS.map((p) => p + had[p].map((i) => i.key)).join('|');
      if (what !== drawn) {
        const f = document.activeElement, kind = f && ['.ins-n', '.ins-o', '.ins-g input'].find((q) => f.matches(q)), was = list.contains(f) && kind ? [f.closest('section').dataset.p, f.dataset.k] : null; held = null; clearTimeout(late);
        drawn = what;
        list.innerHTML = PARTS.filter((p) => had[p].length).map((p) => `<section style="--c:${c.color[p]}" data-p="${p}" aria-label="${M.LANES[p]}"><h3>${M.LANES[p]}</h3><div>${had[p].map(line).join('')}</div></section>`).join('');
        const back = was && $(`section[data-p=${was[0]}] ${kind}[data-k="${was[1]}"]`, list), first = $('.ins-n', list);
        if (back) reach(back); else if (first) stop(first);
      }
      rows = $$('.ins', list).map((el) => {
        const p = el.closest('section').dataset.p, i = had[p].find((x) => x.key === el.dataset.k), ev = i.events, pitch = ev.map((e) => e.m || 0);
        return { el, p, k: i.key, name: i.name, ev, cv: $('canvas', el), on: true, lit: null, long: Math.min(12, Math.max(0.16, ...ev.map((e) => (e.land ? 0 : e.d || 0)))), lo: Math.min(...pitch), hi: Math.max(...pitch) };
      });
      mixed();
    }
    const mixed = () => { marks(); rows.forEach(paint); };
    /** What the buttons say, and which rows are grey. */
    function marks() {
      const m = c.mix;
      for (const r of rows) {
        const off = isOff(r.p, r.k), alone = !!m.lone && m.lone.p === r.p && m.lone.k === r.k, n = $('.ins-n', r.el), o = $('.ins-o', r.el);
        r.on = M.sounds(m, r.p, r.k);
        r.el.classList.toggle('off', !r.on); r.el.classList.toggle('cut', off && !alone);
        if (n.dataset.off !== String(off)) { n.dataset.off = off; $('i', n).innerHTML = icon(off ? 'muted' : 'volume'); }
        n.setAttribute('aria-pressed', !off); n.setAttribute('aria-label', `${cap(r.name)}, ${M.LANES[r.p].toLowerCase()}`); n.title = off ? 'Turn on' : 'Turn off';
        level(r, held === r.k + r.p ? null : M.volOf(m, r.p, r.k));
        o.setAttribute('aria-pressed', alone); o.setAttribute('aria-label', `Hear only the ${r.name}`); o.title = alone ? 'Hear everything again' : 'Hear only this';
      }
      const loud = Object.keys(m.vol).length, quiet = m.lone || m.solo || Object.keys(m.off).length || PARTS.some((p) => m.muted[p]);
      all.hidden = !loud && !quiet; $('span', all).textContent = !loud ? 'Turn all on' : quiet ? 'All back to normal' : 'All volumes back to normal';
    }
    /** What a slider shows. v: percent, or null while it is being moved. */
    function level(r, v) {
      const i = $('.ins-g input', r.el), x = v == null ? +i.value : v, say = x === 100 ? 'Normal' : x ? x + '%' : 'Silent';
      if (v != null) i.value = v;
      i.style.setProperty('--p', (x / M.LOUDEST) * 100 + '%'); i.setAttribute('aria-valuetext', say); i.title = x === 100 ? 'How loud it is' : 'Double-click for normal';
      $('.ins-v', r.el).textContent = x === 100 ? '' : say; r.el.classList.toggle('set', x !== 100);
    }
    /** The notes of one instrument, small: when it plays, and which way the tune goes. */
    function paint(r) {
      const dpr = Math.min(2, devicePixelRatio || 1), w = r.cv.clientWidth, h = r.cv.clientHeight, X = (s) => (s / c.song.duration) * w;
      if (!w || !h) return;
      r.cv.width = Math.round(w * dpr); r.cv.height = Math.round(h * dpr);
      const g = r.cv.getContext('2d'), holes = M.holes(c.mix, c.song)[PARTS.indexOf(r.p)], span = Math.max(7, r.hi - r.lo), low = (r.lo + r.hi) / 2 - span / 2;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const e of r.ev) {
        const x = X(e.t);
        g.fillStyle = r.on && !MG.tape.shut(holes, e.t) ? c.color[r.p] : GREY; g.globalAlpha = Math.min(1, 0.35 + 0.65 * e.v) * (r.on ? Math.min(1, 0.4 + 0.6 * (M.volOf(c.mix, r.p, r.k) / 100)) : 0.55);
        if (e.land) { const l = X((SWELL[e.inst] || 3) * c.song.beatSec); g.beginPath(); g.moveTo(x - l, h - 5); g.lineTo(x, h - 5); g.lineTo(x, 5); g.fill(); continue; }
        if (r.p === 'drums') { const y = (h - 10) * (0.3 + 0.7 * e.v); g.fillRect(x, (h - y) / 2, Math.max(1.5, Math.min(2.5, X(0.06))), y); continue; }
        g.fillRect(x, 5 + (h - 13) * (1 - (e.m - low) / span), Math.max(1.5, X(Math.min(e.d || 0.2, c.song.duration - e.t)) - 0.6), 3);
      }
    }
    /** Is any of its notes sounding at this moment? (They are in time order.) */
    function sounding(r, pos) {
      let a = 0, b = r.ev.length;
      while (a < b) { const m = (a + b) >> 1; if (r.ev[m].t <= pos) a = m + 1; else b = m; }
      while (--a >= 0 && r.ev[a].t > pos - r.long) { const e = r.ev[a]; if (!e.land && e.t + Math.max(0.16, r.p === 'drums' ? 0 : e.d || 0) > pos) return true; }
      return false;
    }
    /** Lights up what is playing. pos: seconds, or -1 while nothing does. */
    function frame(pos) {
      for (const r of rows) { const lit = pos >= 0 && r.on && sounding(r, pos); if (lit !== r.lit) { r.lit = lit; r.el.classList.toggle('lit', lit); } }
    }

    /** Turns one on or off. Without any left the whole group is off, as if by its own button. */
    const flip = (p, k) => c.edit((m) => {
      const keys = MG.instruments.list(c.song)[p].map((i) => i.key), off = new Set(m.muted[p] ? keys : m.off[p] || []);
      if (off.has(k)) off.delete(k); else off.add(k);
      if (m.solo && m.solo !== p) m.solo = null;
      m.lone = null; m.muted[p] = keys.every((x) => off.has(x));
      if (m.muted[p] || !off.size) delete m.off[p]; else m.off[p] = [...off];
    });
    const only = (p, k) => c.edit((m) => { m.lone = m.lone && m.lone.p === p && m.lone.k === k ? null : { p, k }; });
    /** The music follows: that group is recorded again, and the others play on. */
    function set(p, k, v) {
      held = null; clearTimeout(late);
      c.edit((m) => {
        const keys = MG.instruments.list(c.song)[p].map((i) => i.key), off = new Set(m.muted[p] ? keys : m.off[p] || []);
        if (v && off.delete(k)) { m.muted[p] = false; if (off.size) m.off[p] = [...off]; else delete m.off[p]; if (m.solo && m.solo !== p) m.solo = null; } // whoever moves the slider of a silent one wants to hear it
        const o = Object.assign({}, m.vol[p]); if (v === 100) delete o[k]; else o[k] = v;
        if (Object.keys(o).length) m.vol[p] = o; else delete m.vol[p];
      });
    }
    /** One Tab stop for the list, and one for the slider in the same row; the arrow keys go through it. */
    const stop = (b) => { const row = b.closest('.ins'); $$('.ins button, .ins-g input', list).forEach((x) => { x.tabIndex = x === b || (x.type === 'range' ? row.contains(x) : !b.matches('button') && row.contains(x) && x.matches('.ins-n')) ? 0 : -1; }); };
    function reach(b) { stop(b); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); }
    list.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !c.song) return;
      const p = b.closest('section').dataset.p; stop(b);
      if (b.matches('.ins-o')) only(p, b.dataset.k); else flip(p, b.dataset.k);
    });
    list.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.matches('.ins-g input')) { // left and right change the level, up and down go to the next one
        const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return;
        const l = $$('.ins-g input', list), to = l[l.indexOf(e.target) + d]; e.preventDefault(); e.stopPropagation(); if (to) reach(to); return;
      }
      if (!e.target.matches('.ins button') || !/^(Arrow|Home|End)/.test(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      const col = $$(e.target.matches('.ins-o') ? '.ins-o' : '.ins-n', list), i = col.indexOf(e.target), row = e.target.parentNode;
      const to = { ArrowDown: col[i + 1], ArrowUp: col[i - 1], Home: col[0], End: col[col.length - 1], ArrowRight: $('.ins-o', row), ArrowLeft: $('.ins-n', row) }[e.key];
      if (to) reach(to);
    });
    const rowOf = (i) => rows.find((r) => r.el.contains(i)), slider = (e) => e.target.matches('.ins-g input') && c.song && rowOf(e.target);
    list.addEventListener('focusin', (e) => { if (e.target.matches('.ins-g input')) stop(e.target); });
    list.addEventListener('input', (e) => { const r = slider(e); if (!r) return; held = r.k + r.p; level(r, null); clearTimeout(late); late = setTimeout(() => set(r.p, r.k, +e.target.value), 260); });
    list.addEventListener('change', (e) => { const r = slider(e); if (r && held) set(r.p, r.k, +e.target.value); });
    list.addEventListener('dblclick', (e) => { const r = slider(e); if (r) set(r.p, r.k, 100); });
    all.addEventListener('click', () => {
      c.edit((m) => { m.off = {}; m.vol = {}; m.lone = m.solo = null; PARTS.forEach((p) => { m.muted[p] = false; }); });
      const first = $('.ins-n', list); if (first) reach(first);
    });
    return { show, frame, mixed };
  }
  MG.instPanel = panel;
})();
