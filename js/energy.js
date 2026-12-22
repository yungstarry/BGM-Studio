/* Energy: how strong the music is, moment by moment. A column for every few seconds, as high as the song made it; pull one up
   and more instruments join in there and play harder, push it down and they leave. Tune, chords and timing stay, and so does
   every bar that isn't touched. */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, ui = MG.ui, { esc, $, $$ } = ui, { icon } = MG, { clamp } = M;
  const NAMES = ['Almost silent', 'Very calm', 'Calm', 'Relaxed', 'Easy', 'Balanced', 'Lively', 'Energetic', 'Driving', 'Powerful', 'Intense'];
  const mix = (a, b, p) => a + (b - a) * p;
  // ready-made curves. to(p, own, x): p = how far into the song (0 to 1), own = as the song made it, x = {mean, len (seconds), loud (a chorus)}
  const PRESETS = [
    ['build', 'Build to the end', 'M2 13C10 12 20 9 30 2', (p, own) => mix(mix(1.5, 10, p), own, 0.2)],
    ['finish', 'Big finish', 'M2 9H19L22 2H30', (p, own, x) => (p > 1 - clamp(14 / x.len, 0.18, 0.34) ? 10 : Math.min(own, 5.5))],
    ['start', 'Strong start', 'M2 2H10L14 9H30', (p, own, x) => (p < clamp(8 / x.len, 0.1, 0.3) ? 10 : Math.min(own, 6.5))],
    ['middle', 'Calm middle', 'M2 3H9C13 3 12 12 16 12S19 3 23 3H30', (p, own) => (p > 0.36 && p < 0.66 ? Math.min(own, 2) : Math.max(own, 6.5))],
    ['waves', 'Waves', 'M2 12C6 12 6 3 10 3S14 12 18 12 22 3 26 3 29 6 30 8', (p, own, x) => 5.5 - 3.5 * Math.cos(p * Math.PI * 2 * clamp(Math.round(x.len / 26), 1, 6))],
    ['voice', 'Under a voice', 'M2 11H30', (p, own) => Math.min(own, 3)],
    ['even', 'Even all the way', 'M2 7H30', (p, own, x) => mix(own, clamp(x.mean, 4.5, 7), 0.85)],
  ];

  /** c: the timeline it belongs to. {side, main, X(seconds), get song, track, secs, width, onCurve(text, done)} */
  function panel(c) {
    let bars = [], cells = [], drag = null, last = null, over = -1;
    c.side.innerHTML = `<div class="en-h"><h2>Energy</h2><button class="en-auto" hidden>${icon('reset')}Back to auto</button></div><p>Drag a bar up or down, or draw across them. Dashes show where it was.</p>
      <div class="en-pre" role="group" aria-label="Ready-made curves">${PRESETS.map(([id, name, d]) => `<button data-e="${id}"><svg viewBox="0 0 32 15" aria-hidden="true"><path d="${d}"/></svg>${name}</button>`).join('')}</div>`;
    c.main.innerHTML = '<div class="en-map"><div class="en-cs" role="group" aria-label="Energy over the song"></div><output class="en-tip" hidden></output></div>';
    const map = $('.en-map', c.main), row = $('.en-cs', c.main), tip = $('.en-tip', c.main), auto = $('.en-auto', c.side);
    const now = (x) => clamp(x.own + x.d, 0, 10);

    /** Bars of a song, and the columns they are shown in: whole sections, cut into pieces of a few seconds. */
    function read() {
      const { song, secs, track } = c, list = MG.FORM.readCurve(track.settings.curve), len = song.duration;
      bars = song.power.map((p, i, all) => { const end = i + 1 < all.length ? all[i + 1].t : song.endT; return { t: p.t, end, own: p.own, fixed: p.fixed, d: p.fixed ? 0 : at(list, (p.t + end) / 2 / len) }; });
      const want = clamp(len / 14, 2, 8), barSec = song.barSec, n = [1, 2, 4, 8].reduce((a, b) => (Math.abs(Math.log(b * barSec / want)) < Math.abs(Math.log(a * barSec / want)) ? b : a));
      cells = [];
      secs.forEach((s, i) => {
        const mine = bars.map((b, j) => j).filter((j) => bars[j].t >= s.start - 0.06 && bars[j].t < s.end - 0.06);
        for (let k = 0; k < mine.length;) { const rest = mine.length - k, take = rest < n * 1.5 ? rest : n, js = mine.slice(k, k + take); cells.push(cell(js, i, k === 0)); k += take; }
      });
      if (cells.length) { cells[0].a = 0; cells[cells.length - 1].z = len; }
    }
    const at = (list, p) => { let d = 0; for (const x of list || []) { if (x.a > p + 1e-6) break; d = x.d; } return d; };
    const mean = (l) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
    function cell(js, sec, first) { const l = js.map((j) => bars[j]); return { js, sec, first, a: l[0].t, z: l[l.length - 1].end, own: mean(l.map((b) => b.own)), d: mean(l.map((b) => b.d)), fixed: l.every((b) => b.fixed), why: c.song.sections[sec].tag }; }
    const text = () => MG.FORM.writeCurve(bars.map((b) => ({ a: b.t / c.song.duration, d: b.d })));
    /** Gives a column a new height (0 to 10), or none of its own. */
    function put(i, v) { const x = cells[i]; if (!x || x.fixed) return false; const d = v == null ? 0 : clamp(Math.round((v - x.own) * 2) / 2, -8.5, 9); if (d === x.d) return false; x.d = d; x.js.forEach((j) => { bars[j].d = bars[j].fixed ? 0 : d; }); return true; }

    // ---------------------------------------------------------------- showing it
    function show() {
      if (drag) return; // the columns follow the hand; the score follows them
      const had = row.contains(document.activeElement) ? +document.activeElement.dataset.i : -1;
      read();
      row.innerHTML = cells.map((x, i) => { const w = c.X(x.z - x.a); return `<div class="en-c${x.first ? ' first' : ''}${x.fixed ? ' fixed' : ''}" data-i="${i}" ${x.fixed ? 'aria-hidden="true"' : `role="slider" tabindex="${i ? -1 : 0}" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="10"`} style="left:${(x.a / c.song.duration) * 100}%;width:${w.toFixed(1)}px"><i></i><u></u>${w > 24 ? '<b></b>' : ''}</div>`; }).join('');
      paint();
      if (had >= 0) focus(Math.min(had, cells.length - 1));
    }
    function paint() {
      $$('.en-c', row).forEach((el, i) => {
        const x = cells[i], v = now(x), s = c.secs[x.sec];
        el.style.setProperty('--v', x.fixed ? 0 : v / 10); el.style.setProperty('--o', x.own / 10); el.classList.toggle('set', !!x.d); el.classList.toggle('near', Math.abs(now(x) - x.own) < 1);
        if (x.fixed) { el.title = x.why === 'Z' ? 'The music stops here on purpose. Shape decides that' : 'One big hit opens the song. Start decides that'; return; }
        const b = $('b', el); if (b) b.textContent = Math.round(v);
        el.setAttribute('aria-valuenow', Math.round(v)); el.setAttribute('aria-valuetext', `${Math.round(v)}, ${NAMES[Math.round(v)]}`); el.setAttribute('aria-label', `${s.name}, ${M.fmt(x.a)} to ${M.fmt(x.z)}`);
      });
      auto.hidden = !bars.some((b) => b.d);
      say(over);
    }
    /** The label over a column: what it stands at, and when that is. */
    function say(i) {
      over = i; const x = cells[i]; tip.hidden = !x || x.fixed; if (tip.hidden) return;
      const v = Math.round(now(x)); tip.innerHTML = `<b>${v}</b> ${NAMES[v]} <span>${M.fmt(x.a)} to ${M.fmt(x.z)}</span>`;
      const mid = c.X((x.a + x.z) / 2), w = tip.offsetWidth, h = map.clientHeight, y = (1 - now(x) / 10) * h; tip.style.left = clamp(mid - w / 2, 0, c.width - w) + 'px'; tip.style.top = clamp(y - 34, 2, h - 34) + 'px';
    }
    const focus = (i) => { const l = $$('.en-c', row); l.forEach((e, j) => { if (!cells[j].fixed) e.tabIndex = j === i ? 0 : -1; }); if (l[i]) l[i].focus({ preventScroll: true }); };
    const send = (done) => c.onCurve(text(), done);

    // ---------------------------------------------------------------- hands on
    const where = (e) => { const r = map.getBoundingClientRect(), x = clamp(e.clientX - r.left, 0, r.width - 0.5), s = (x / r.width) * c.song.duration; return { i: cells.findIndex((q) => s >= q.a && s < q.z), v: clamp(Math.round((1 - (e.clientY - r.top - 4) / (r.height - 8)) * 10), 0, 10) }; };
    map.addEventListener('pointerdown', (e) => {
      if (e.button || !c.song) return;
      const p = where(e); if (p.i < 0 || cells[p.i].fixed) return;
      const twice = last && last.i === p.i && e.timeStamp - last.t < 500; last = twice ? null : { i: p.i, t: e.timeStamp };
      drag = { i: p.i, v: p.v, was: text(), twice }; map.setPointerCapture(e.pointerId); map.classList.add('drag'); e.preventDefault(); focus(p.i);
      put(p.i, p.v); over = p.i; paint(); send(false);
    });
    map.addEventListener('pointermove', (e) => {
      if (!c.song) return;
      const p = where(e);
      if (!drag) { if (e.pointerType === 'mouse' && p.i !== over) say(p.i); return; }
      if (p.i < 0 || (p.i === drag.i && p.v === drag.v)) return;
      const n = p.i - drag.i, dir = Math.sign(n) || 1; let any = false; // a quick stroke leaves no column out
      for (let k = 1; k <= Math.max(1, Math.abs(n)); k++) if (put(n ? drag.i + dir * k : p.i, Math.round(mix(drag.v, p.v, k / Math.max(1, Math.abs(n)))))) any = true;
      Object.assign(drag, { i: p.i, v: p.v, twice: false }); last = null; over = p.i; paint(); if (any) send(false);
    });
    const up = (e) => {
      if (!drag) return;
      const d = drag; drag = null; map.classList.remove('drag');
      if (d.twice && e.type !== 'pointercancel' && put(d.i, null)) { paint(); send(true); return; } // pressed twice: back to how the song made it
      if (e.type === 'pointercancel') { c.onCurve(null, null); return; }
      if (text() !== d.was) send(true); else c.onCurve(null, null);
      if (e.pointerType !== 'mouse') say(-1);
    };
    map.addEventListener('pointerup', up); map.addEventListener('pointercancel', up);
    map.addEventListener('pointerleave', () => { if (!drag) say(-1); });
    row.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) say(+e.target.dataset.i); }); row.addEventListener('focusout', () => { if (!drag) say(-1); });
    row.addEventListener('keydown', (e) => {
      const i = +e.target.dataset.i, x = cells[i]; if (!x || e.ctrlKey || e.metaKey || e.altKey) return;
      const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key], v = { ArrowUp: Math.round(now(x)) + 1, ArrowDown: Math.round(now(x)) - 1, PageUp: now(x) + 3, PageDown: now(x) - 3, Home: 0, End: 10 }[e.key], none = e.key === 'Delete' || e.key === 'Backspace';
      if (!side && v == null && !none) return;
      e.preventDefault(); e.stopPropagation();
      if (side) { for (let j = i + side; cells[j]; j += side) if (!cells[j].fixed) { focus(j); say(j); return; } return; }
      if (put(i, none ? null : clamp(Math.round(v), 0, 10))) { over = i; paint(); send(true); }
    });
    c.side.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || !c.song) return;
      if (b === auto) { cells.forEach((x, i) => put(i, null)); bars.forEach((x) => { x.d = 0; }); } else {
        const to = PRESETS.find((p) => p[0] === b.dataset.e)[3], len = c.song.duration, free = cells.filter((x) => !x.fixed), x0 = { len, mean: free.reduce((a, x) => a + x.own * (x.z - x.a), 0) / Math.max(1, free.reduce((a, x) => a + x.z - x.a, 0)) };
        cells.forEach((x, i) => put(i, clamp(to(((x.a + x.z) / 2) / len, x.own, x0), 0, 10)));
      }
      paint(); send(true);
    });
    return { show };
  }
  MG.energyPanel = Object.assign(panel, { NAMES });
})();
