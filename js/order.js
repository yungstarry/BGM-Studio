/* The sections of a song as a row of boxes, above its timeline: drag them into another order, pull the edge between two of
   them, press one to say what it is and how long it lasts, add one, take one out. Nothing happens to the song until Regenerate is pressed; then it is written
   again in that order (settings.order in forms.js), as a version of its own.
   Lengths are whole bars. An edge that is let go on the white line is the exception: it is locked to that very second, and the
   song plays a little slower or faster for it (settings.order, the T at its end). There can be one of those.
   A length that somebody chose stays, the other sections share what is left, so the row always adds up
   to the length of the song; where it can't, a line below says how much is missing or too much. */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, F = MG.FORM, ui = MG.ui, { esc, $, $$ } = ui, { icon } = MG;
  const KEEP = 'bgm.order.v1', GAP = 4, SLIM = [52, 44], OFFSET = 0.03;
  const SAY = { n: 'Opens the song', V: 'Calmer, with the tune', P: 'Rises into what comes next', C: 'The biggest part', I: 'The band without the tune', B: 'Something different', b: 'The drums drop out', Z: 'The music stops for a moment', O: 'Winds down' };
  const KINDS = Object.keys(SAY), plain = (tag) => ({ v: 'V', X: 'C', i: 'I', J: 'n' }[tag] || tag), nameOf = (tag) => F.NAMES[tag];
  /** A length as people say it: 6.7 s, 10 s, 1:04. */
  const say = (s) => (s < 59.95 ? `${Math.round(s * 10) / 10} s` : M.fmt(Math.round(s)));

  /** o: onGo({order (text), from (for each section, which one of the song it was, or -1), more (seconds the song gets longer), hit}), onChange(), fixed(): the length of the song can't change, where(): seconds played, or -1, line(): where the playhead stands, or -1, onEdge(seconds, words): an edge is being pulled to there; null when it is let go, onHome(): back to the order the song came with */
  MG.orderRow = function (box, o) {
    box.innerHTML = `<div class="or-h"><span>Song order</span><p role="status"></p></div>
      <div class="or-w"><div class="or-s" role="group" aria-label="The sections of the song, in order"><div class="or-l"><i class="or-e" title="Drag to make one longer and the other shorter" hidden></i><i class="or-at" hidden></i><i class="or-lk" hidden></i></div></div><button class="or-p" data-to="-1" aria-label="Earlier sections" tabindex="-1">${icon('left')}</button><button class="or-p" data-to="1" aria-label="Later sections" tabindex="-1">${icon('right')}</button></div>
      <button class="or-add" aria-haspopup="menu" aria-label="Add a section" title="Add a section">${icon('plus')}</button><button class="btn or-go" disabled>${icon('turn')}Regenerate</button><div class="or-m" role="alert" hidden></div>`;
    const strip = $('.or-s', box), line = $('.or-l', box), go = $('.or-go', box), note = $('.or-h p', box), alarm = $('.or-m', box);
    const plus = $('.or-add', box), edge = $('.or-e', box), pin = $('.or-at', box), pinned = $('.or-lk', box), els = new Map();
    let D = null, first = '', past = [], future = [], id = 0, drag = null, skip = false, open = null, lit = -1;

    // ---------------------------------------------------------------- what there is
    const spot = () => (D.pin ? [D.parts.findIndex((p) => p.id === D.pin.id), D.pin.t] : null);
    const text = () => JSON.stringify([D.parts.map((p) => [p.src, p.tag, p.look, p.want, p.set]), D.more, spot()]);
    const dirty = () => !!D && text() !== first;
    /** How long a bar is, and how long the end rings out: by itself, or with an edge locked to a second (D.pin). */
    const grid = () => D.pin || D;
    /** The bars of each section. With an edge locked, the sections before it share the bars before it, and those after it the rest. */
    function dealt(parts = D.parts, n = D.n + D.more) {
      if (!D.pin) return F.deal(parts, n);
      const i = parts.findIndex((p) => p.id === D.pin.id); if (i < 1) return { bars: parts.map((p) => p.want), over: 1 };
      const a = F.deal(parts.slice(0, i), D.pin.pre), b = F.deal(parts.slice(i), D.pin.post);
      return { bars: a.bars.concat(b.bars), over: a.over || b.over };
    }
    const lengthNow = () => D.duration + D.more * D.bar;
    /** Locks the start of section i to second t: asks the composer how the song would be then. null if that can't be. */
    function lock(i, t) {
      const g = F.lock(t, D.bar0); if (!g || i < 1) return null;
      const s = Object.assign({}, D.s, { duration: lengthNow(), order: F.writeOrder(D.parts.map((p) => ({ tag: p.tag, look: p.look, len: Math.max(1, p.want) * g.barSec, set: false })), { i, t }) }), x = M.song(M.norm(s)), n = x.sections.reduce((a, q) => a + q.bars, 0);
      return x.sections.length === D.parts.length && Math.abs(x.sections[i].time - t) < 0.02 ? { id: D.parts[i].id, t, pre: g.pre, post: n - g.pre, bar: x.barSec, tail: Math.max(0, x.duration - OFFSET - n * x.barSec), bpm: x.bpm } : null;
    }
    const usual = (tag) => (tag === 'Z' ? Math.max(1, Math.round(2.8 / D.bar)) : Math.pow(2, M.clamp(Math.round(Math.log2(7 / D.bar)), 0, 3)));
    const seconds = (bars, last) => bars * grid().bar + (last ? grid().tail : 0);
    const lastOne = (p) => D.parts[D.parts.length - 1] === p;
    /** The sections of a song as they are now. */
    function read(song, t) {
      const s = t.settings, chosen = F.readOrder(s.order), base = s.extensionChain.length ? M.song(M.norm(Object.assign({}, s, { extensionChain: [] }))) : song; // a song that was made longer is written in one go
      const at = chosen && chosen.pin && base.sections[chosen.pin.i] && Math.abs(base.sections[chosen.pin.i].time - chosen.pin.t) < 0.02 ? chosen.pin : null, free = at ? M.song(M.norm(Object.assign({}, s, { order: F.loose(s.order) }))) : base; // free: the song at its own speed
      const sum = (x) => x.sections.reduce((a, q) => a + q.bars, 0), ring = (x) => Math.max(0, x.duration - OFFSET - sum(x) * x.barSec), n = sum(base), bar = base.barSec, tail = ring(base), all = song.sections;
      const parts = all.map((x, i) => { const long = (all[i + 1] ? all[i + 1].time : song.duration) - (i ? x.time : 0); return { id: ++id, tag: x.box[0], look: x.box.slice(1), want: song === base ? x.bars : Math.max(1, Math.round((long - (i === all.length - 1 ? tail : 0)) / bar)), set: !!(chosen && chosen.length === all.length && chosen[i].set), src: i }; });
      const locked = at && { id: parts[at.i].id, t: at.t, pre: all.slice(0, at.i).reduce((a, q) => a + q.bars, 0), bar, tail, bpm: base.bpm }; if (locked) locked.post = n - locked.pre;
      return { s: Object.assign({}, s, { engine: s.engine >= M.FORMS ? s.engine : M.NOW, form: null, start: null, intro: null, hit: null, curve: null, extensionChain: [] }), beats: Math.round((base.barSec * base.bpm) / 60), bpm: free.bpm, bar0: (Math.round((base.barSec * base.bpm) / 60) * 60) / s.bpm, pin: locked, pin0: at,
        code: t.id, own: !!chosen, n: sum(free), bar: free.barSec, tail: ring(free), more: 0, parts, last: null, peak: all.findIndex((x) => x.isPeak && x.type === 'B'), hit: s.hit, duration: s.duration };
    }
    const same = (a, b) => !!a && !!b && a.song === b.song && a.n === b.n && a.bar.toFixed(3) === b.bar.toFixed(3) && a.sig === b.sig;
    /** Shows a song. A change that wasn't regenerated yet stays, as long as it is another version of the same song (whose) with the same sections. */
    function show(song, t, whose) {
      const now = read(song, t); now.song = whose; now.sig = now.parts.map((p) => p.tag + p.look + p.want + p.set).join(' ') + (now.pin ? now.pin.t : '');
      if (same(D, now) && dirty()) { D.code = now.code; D.s = now.s; D.bar0 = now.bar0; D.bpm = now.bpm; D.own = now.own; D.hit = now.hit; D.duration = now.duration; keep(); draw(); return; }
      const was = !D && M.store.get(KEEP, null); shut();
      D = now; first = text(); past = []; future = [];
      if (was && was.code === now.code && Array.isArray(was.parts) && was.parts.length) { // the page was refreshed
        D.parts = was.parts.filter((p) => p && F.NAMES[p.tag] && /^[0-9a-z]{2}[0-9a-y]$/.test(p.look) && p.want >= 1).map((p) => ({ id: ++id, tag: p.tag, look: p.look, want: +p.want, set: !!p.set, src: Number.isInteger(p.src) ? p.src : -1 })); D.more = M.int(was.more, -400, 400, 0); D.pin = null;
        if (!D.parts.length) { D = read(song, t); D.song = now.song; D.sig = now.sig; } else if (Array.isArray(was.pin) && D.parts[was.pin[0]]) { D.pin = lock(+was.pin[0], +was.pin[1]); if (D.pin && dealt().over) D.pin = null; }
      }
      keep(); draw(true);
    }
    const keep = () => { if (dirty()) M.store.set(KEEP, { code: D.code, parts: D.parts, more: D.more, pin: spot() }); else M.store.drop(KEEP); };
    const copy = () => ({ parts: D.parts.map((p) => Object.assign({}, p)), more: D.more, last: D.last, pin: D.pin });
    /** Every change goes through here, so that each can be taken back. */
    function change(fn) {
      const was = copy(); fn();
      if (D.pin && D.pin === was.pin && dealt().over) { D.pin = null; const p = D.parts.find((x) => x.id === was.pin.id); if (p) ui.toast(`${nameOf(p.tag)} isn’t locked to ${M.fmtTenths(was.pin.t)} any more, and the song has its own speed again.`); } // it was moved, or the lengths before it say otherwise
      if (JSON.stringify([was.parts, was.more, was.pin]) === JSON.stringify([D.parts, D.more, D.pin])) return;
      past.push(was); if (past.length > 80) past.shift(); future = [];
      keep(); draw(); o.onChange();
    }
    /** Takes the last change back; false if there is none that wasn't regenerated yet. */
    function undo(back = true) {
      const from = back ? past : future, to = back ? future : past; if (!D || !from.length) return false;
      to.push(copy()); Object.assign(D, from.pop()); shut(); keep(); draw(); o.onChange(); return true;
    }
    const reset = () => change(() => { const back = JSON.parse(first); D.parts = back[0].map(([src, tag, look, want, set]) => Object.assign({ id: (D.parts.find((p) => p.src === src) || { id: ++id }).id }, { src, tag, look, want, set })); D.more = back[1]; const seen = new Set(); D.parts.forEach((p) => { if (seen.has(p.id)) p.id = ++id; seen.add(p.id); }); D.last = null; D.pin = null; if (back[2] && D.parts[back[2][0]]) D.pin = lock(back[2][0], back[2][1]); });

    // ---------------------------------------------------------------- the row
    /** How wide each box is: by its length, but never too narrow to be grabbed. */
    function widths(bars) {
      const k = bars.length, room = strip.clientWidth - 6 - GAP * (k - 1), least = room / k >= SLIM[0] + 8 ? SLIM[0] : SLIM[1]; let slim = new Set(), unit = 0;
      if (k * least >= room) return bars.map((b) => SLIM[0] + Math.min(26, b * 1.6)); // more than fits: the row can be pushed along
      for (;;) { const rest = bars.filter((b, i) => !slim.has(i)).reduce((a, b) => a + b, 0); unit = (room - slim.size * least) / (rest || 1); const more = bars.map((b, i) => i).filter((i) => !slim.has(i) && bars[i] * unit < least); if (!more.length || !rest) break; more.forEach((i) => slim.add(i)); }
      return bars.map((b, i) => (slim.has(i) ? least : b * unit));
    }
    /** The name, the length and the width of one box. */
    function face(p, w, bars, sec) {
      const e = els.get(p.id), name = nameOf(p.tag), nm = ui.fitName(name, w - 9), long = say(sec != null ? sec : seconds(bars, lastOne(p)));
      e.style.width = w.toFixed(1) + 'px'; $('b', e).textContent = nm.text || name.slice(0, 3) + '.'; $('b', e).style.fontStretch = nm.wide || '62.5%'; $('small', e).textContent = w < 40 ? long.replace(' s', '') : long;
      return long;
    }
    function draw(still) {
      if (!D) return;
      const { bars, over } = dealt(), W = strip.clientWidth ? widths(bars) : bars.map(() => SLIM[0]), on = document.activeElement, had = line.contains(on) && on.dataset.id, alive = new Set(D.parts.map((p) => p.id));
      line.classList.toggle('still', !!still);
      for (const [k, e] of els) if (!alive.has(k)) { e.remove(); els.delete(k); }
      D.parts.forEach((p, i) => {
        let e = els.get(p.id), born = !e;
        if (born) { e = document.createElement('button'); e.className = 'or-b'; e.dataset.id = p.id; e.setAttribute('aria-haspopup', 'dialog'); e.innerHTML = '<b></b><small></small>'; els.set(p.id, e); }
        if (line.children[i] !== e) line.insertBefore(e, line.children[i]);
        const name = nameOf(p.tag), long = face(p, W[i], bars[i]), k = plain(p.tag); p.now = bars[i];
        if (e.dataset.k !== k) e.dataset.k = k;
        e.classList.toggle('set', p.set);
        e.title = `${name}, ${long}${p.set ? ', as you set it' : ''}${D.pin && D.pin.id === p.id ? `, starts exactly at ${M.fmtTenths(D.pin.t)}` : ''}. Drag it to another place, pull its edge to make it longer or shorter, or press it to change it`; e.setAttribute('aria-label', `${i + 1}. ${name}, ${long}${p.set ? ', length chosen' : ''}`);
        if (born && !still) { e.classList.add('fresh'); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
      });
      if (had && line.contains(on)) on.focus({ preventScroll: true });
      const held = spot(); pinned.hidden = !held; if (held) { pinned.style.left = `${(W.slice(0, held[0]).reduce((a, b) => a + b, 0) + GAP * (held[0] - 0.5)).toFixed(1)}px`; }
      plus.disabled = D.parts.length >= Math.min(40, D.n + D.more);
      // how it adds up
      const now = dirty(), total = lengthNow(), wrong = Math.abs(over) * D.bar;
      go.disabled = !now || !!over; go.classList.toggle('main', now && !over);
      go.title = over ? 'First the lengths have to add up' : now ? 'Writes the song again in this order. The one you have stays, under Versions' : 'Move a section or change its length first';
      note.className = over ? 'bad' : ''; note.innerHTML = !now ? (D.own ? '<span>Your order</span><button data-o="home" title="The order this song came with. Yours stays, under Versions">Back to original</button>' : M.TOUCH ? 'Hold to move, tap to change' : 'Drag to move, press to change') : `<span>${over ? `${say(wrong)} ${over > 0 ? 'too long' : 'left over'}` : `Total ${M.fmt(Math.round(total))}`}</span><button data-o="reset" title="Back to how the song is now">Put back</button>`;
      alarm.hidden = !over;
      if (over) {
        const others = freed(), ok = !dealt(others).over, longer = total + over * D.bar, can = !o.fixed() && longer >= M.MIN && longer <= M.MAX;
        alarm.innerHTML = `<span>${over > 0 ? `${say(wrong)} too long for this song.` : `${say(wrong)} of the song ${wrong === 1 ? 'is' : 'are'} not used yet.`}</span>${ok ? `<button class="btn slim" data-o="share">${over > 0 ? 'Shorten the others' : 'Give it to the others'}</button>` : ''}${can ? `<button class="btn slim" data-o="long">Make the song ${M.fmt(Math.round(longer))}</button>` : ''}`;
      }
      sides(); near(-1);
      if (still) { void line.offsetWidth; line.classList.remove('still'); }
      if (open) open.fill();
      lit = -1; ui.poke();
    }
    /** There is more of the row to the left or to the right. */
    const sides = () => { const x = strip.scrollLeft, wide = line.scrollWidth - strip.clientWidth + 6; strip.parentNode.classList.toggle('to-l', x > 4); strip.parentNode.classList.toggle('to-r', wide - x > 8); };
    strip.addEventListener('scroll', sides, { passive: true }); line.addEventListener('transitionend', sides);
    /** All lengths are free again, except the one that was changed last. */
    const freed = () => { const keepIt = D.parts.some((p) => p.id === D.last && p.set) ? D.last : (D.parts.filter((p) => p.set).pop() || {}).id; return D.parts.map((p) => (p.set && p.id !== keepIt ? Object.assign({}, p, { set: false }) : p)); };
    /** The section that is being heard, wherever its box is now. */
    function frame() {
      if (!D || !box.offsetParent) return;
      const s = o.where(), at = s < 0 || !D.times ? -1 : D.times.reduce((m, t, i) => (s >= t - 0.02 ? i : m), 0);
      if (at === lit) return; lit = at;
      for (const p of D.parts) { const e = els.get(p.id); if (e) e.classList.toggle('now', at >= 0 && p.src === at); }
    }

    // ---------------------------------------------------------------- changes
    const place = (from, to) => change(() => { const [p] = D.parts.splice(from, 1); D.parts.splice(to, 0, p); });
    const drop = (p) => { if (D.parts.length < 2) return; const i = D.parts.indexOf(p); shut(); change(() => { D.parts.splice(i, 1); }); const e = els.get((D.parts[i] || D.parts[i - 1]).id); if (e) e.focus({ preventScroll: true }); };
    const lookOf = (tag) => (tag === 'n' ? '50w' : '00y');
    function add(tag) {
      const at = D.parts.findIndex((p) => p.id === D.last), end = D.parts.length, i = tag === 'n' ? 0 : at >= 0 ? at + 1 : plain(D.parts[end - 1].tag) === 'O' && tag !== 'O' ? end - 1 : end, p = { id: ++id, tag, look: lookOf(tag), want: usual(tag), set: false, src: -1 };
      change(() => { D.parts.splice(i, 0, p); D.last = p.id; }); const e = els.get(p.id); if (e) e.focus({ preventScroll: true });
    }
    /** A length in seconds, as near as whole bars come to it. */
    function setLength(p, s) { const bars = Math.max(1, Math.round((s - (lastOne(p) ? grid().tail : 0)) / grid().bar)); change(() => { p.want = Math.min(400, bars); p.set = true; D.last = p.id; }); }
    /** The edge at the end of section i goes to where that one is n bars long. The next one takes what is left, so everything else stays where it is. */
    const cut = (i, n) => change(() => { if (D.pin && D.pin.id === D.parts[i + 1].id) D.pin = null; const { bars, over } = dealt(), p = D.parts[i]; if (!over) { D.parts.forEach((x, j) => { x.want = bars[j]; }); D.parts[i + 1].want = bars[i] + bars[i + 1] - n; } p.want = n; p.set = true; D.last = p.id; });
    /** That edge goes to second t and is locked there. n: the bars of section i then. */
    function cutAt(i, n, t) {
      const asked = lock(i + 1, t); if (!asked) { cut(i, n); return false; }
      const old = D.pin; if (old && old.id === D.parts[i + 1].id) D.pin = null; const { bars } = dealt(); D.pin = old;
      change(() => {
        D.parts.forEach((x, j) => { x.want = bars[j]; }); D.parts[i].want = n; D.parts[i + 1].want = Math.max(1, bars[i] + bars[i + 1] - n); D.pin = asked; D.last = D.parts[i].id;
        for (const all of [false, true]) if (dealt().over) D.parts.forEach((x, j) => { if (j !== i && (all || j > i)) x.set = false; }); // the song may have a bar more or less now, and somebody has to take it
      });
      return !!D.pin;
    }
    /** What a lock does to the speed, in words. */
    const speed = (from, to) => { const a = Math.round(from), b = Math.round(to), far = Math.abs(to / from - 1); return far < 0.0015 ? 'The speed stays the same.' : `The song plays ${far < 0.02 ? 'a tiny bit' : far < 0.07 ? 'slightly' : 'clearly'} ${to > from ? 'faster' : 'slower'} for it: ${a === b ? 'less than 1 BPM' : `${b} BPM instead of ${a}`}.`; };
    const step = (p, d) => { const b = p.now + d; if (b >= 1) change(() => { p.want = b; p.set = true; D.last = p.id; }); };

    const shut = () => { if (open) { open = null; ui.closePop(); } };
    /** What one section is and how long it lasts. */
    function edit(p) {
      const e = els.get(p.id), q = ui.popover(e, `<div class="orp-k" role="group" aria-label="What it is">${KINDS.map((k) => `<button data-k="${k}" title="${SAY[k]}">${nameOf(k)}</button>`).join('')}</div>
        <div class="orp-l"><label for="orpLen">Length</label><button class="ib" data-d="-1" aria-label="Shorter">${icon('minus')}</button><span class="field"><input id="orpLen" inputmode="decimal" autocomplete="off" aria-label="Length in seconds"><i>sec</i></span><button class="ib" data-d="1" aria-label="Longer">${icon('plus')}</button><button class="auto" data-free title="It takes its share of what the others leave">Auto</button></div>
        <p class="hint" role="status"></p><p class="orp-x" hidden><span></span><button data-loose>Unlock</button></p>
        <div class="orp-a"><button class="ib" data-m="-1" aria-label="Move it left" title="Move it left">${icon('left')}</button><button class="ib" data-m="1" aria-label="Move it right" title="Move it right">${icon('right')}</button><button class="btn slim quiet" data-copy>${icon('copy')}Duplicate</button><button class="btn slim quiet" data-del>${icon('trash')}Remove</button></div>`, { cls: 'orp', label: nameOf(p.tag), onClose: () => { open = null; } });
      if (!q) return;
      const len = $('input', q.el); let asked = null;
      const fill = () => {
        if (!D.parts.includes(p)) return;
        const i = D.parts.indexOf(p), long = seconds(p.now, lastOne(p)), { over } = dealt(), k = plain(p.tag), title = $('.pop-h', q.el);
        if (title) title.textContent = nameOf(p.tag);
        $$('[data-k]', q.el).forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === k));
        if (document.activeElement !== len || asked != null) len.value = Math.round(long * 10) / 10;
        $('[data-free]', q.el).hidden = !p.set; $('[data-d="-1"]', q.el).disabled = p.now <= 1; $('[data-m="-1"]', q.el).disabled = !i; $('[data-m="1"]', q.el).disabled = i === D.parts.length - 1;
        $('[data-del]', q.el).disabled = D.parts.length < 2; $('[data-copy]', q.el).disabled = plus.disabled;
        const held = D.pin && D.pin.id === p.id; $('.orp-x', q.el).hidden = !held; if (held) $('.orp-x span', q.el).textContent = `Locked: starts exactly at ${M.fmtTenths(D.pin.t)}.`;
        const hint = $('.hint', q.el), far = asked != null && Math.abs(asked - long) > 0.15; hint.classList.toggle('bad', !!over);
        hint.textContent = over ? `Now ${say(Math.abs(over) * D.bar)} ${over > 0 ? 'too long' : 'left over'}.` : far ? `${say(long)} is the closest: this song moves in steps of ${say(grid().bar)}${lastOne(p) ? ', and its end rings out' : ''}.` : p.set ? 'It keeps this length. The others share the rest.' : SAY[k] + '.';
      };
      open = { fill, id: p.id }; fill(); if (!M.TOUCH) { len.focus({ preventScroll: true }); len.select(); }
      const typed = () => { const v = len.value.trim().replace(',', '.').replace(/\s*(s|sec|seconds?)$/i, ''), s = /^\d+(\.\d+)?$/.test(v) ? +v : M.parseTime(v, 30); if (!(s > 0)) { asked = 0; fill(); asked = null; return; } if (Math.abs(s - Math.round(seconds(p.now, lastOne(p)) * 10) / 10) < 0.001) return; asked = Math.min(s, 600); setLength(p, asked); fill(); asked = null; };
      len.addEventListener('change', typed);
      len.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); typed(); len.select(); } else if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') { ev.preventDefault(); ev.stopPropagation(); asked = p.now * grid().bar; step(p, ev.key === 'ArrowUp' ? 1 : -1); asked = null; len.value = Math.round(seconds(p.now, lastOne(p)) * 10) / 10; len.select(); } });
      q.el.addEventListener('click', (ev) => {
        const b = ev.target.closest('button'); if (!b) return; const d = b.dataset, i = D.parts.indexOf(p);
        if (d.k) { if (d.k !== plain(p.tag)) change(() => { const z = p.tag === 'Z' || d.k === 'Z'; p.tag = d.k; p.look = lookOf(d.k); if (z && !p.set) p.want = usual(d.k); D.last = p.id; }); } else if (d.d) step(p, +d.d); else if ('loose' in d) change(() => { D.pin = null; }); else if ('free' in d) change(() => { p.set = false; p.want = usual(plain(p.tag)); }); else if (d.m) { if (D.parts[i + +d.m]) { D.last = p.id; place(i, i + +d.m); } } else if ('copy' in d) { const twin = Object.assign({}, p, { id: ++id }); change(() => { D.parts.splice(i + 1, 0, twin); D.last = twin.id; }); } else if ('del' in d) drop(p);
      });
    }
    function regenerate() {
      const { bars, over } = dealt(); if (over || !dirty()) return;
      const end = D.parts.length - 1, list = F.crown(D.parts.map((p, i) => ({ tag: p.tag, look: p.look, len: seconds(bars[i], i === end), set: p.set })), D.hit != null && !D.pin), held = spot();
      let hit = null; // a big moment on an exact second goes along with its chorus
      if (D.hit != null && !held) { const i = D.parts.findIndex((p) => p.src === D.peak), at = i < 0 ? 0 : OFFSET + bars.slice(0, i).reduce((a, b) => a + b, 0) * D.bar; if (at >= 3 && at <= M.lastHit(D.duration + D.more * D.bar)) hit = Math.abs(at - D.hit) < 0.15 ? D.hit : Math.round(at * 10) / 10; }
      shut(); o.onGo({ order: F.writeOrder(list, held && { i: held[0], t: held[1] }), from: D.parts.map((p) => p.src), more: D.more * D.bar, hit, lock: held && { name: nameOf(D.parts[held[0]].tag), t: held[1], fresh: !(D.pin0 && Math.abs(D.pin0.t - held[1]) < 0.001) } });
    }

    // ---------------------------------------------------------------- hands on
    box.addEventListener('click', (e) => {
      if (skip) { skip = false; return; }
      const b = e.target.closest('button'); if (!b || !D) return;
      if (b === go) regenerate(); else if (b.dataset.to) strip.scrollBy({ left: b.dataset.to * strip.clientWidth * 0.75, behavior: 'smooth' }); else if (b === plus) ui.menu(plus, KINDS.map((k) => ({ label: nameOf(k), hint: SAY[k], act: () => add(k) })), { label: 'Add a section', cls: 'or-menu' });
      else if (b.dataset.o === 'reset') { shut(); reset(); } else if (b.dataset.o === 'home') { shut(); o.onHome(); } else if (b.dataset.o === 'share') change(() => { D.parts = freed(); }); else if (b.dataset.o === 'long') { const { over } = dealt(); change(() => { D.more += over; }); } else if (b.dataset.id) { const p = D.parts.find((x) => x.id === +b.dataset.id); D.last = p.id; edit(p); }
    });
    line.addEventListener('keydown', (e) => {
      const b = e.target.closest('.or-b'); if (!b) return;
      const i = D.parts.findIndex((p) => p.id === +b.dataset.id), d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (d) { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) { const j = Math.min(i, D.parts.length - 2), n = j < 0 ? 0 : D.parts[j].now + (j < i ? -d : d); if (n >= 1 && (dealt().over || D.parts[j + 1].now + D.parts[j].now - n >= 1)) cut(j, n); } else if (e.altKey) { if (D.parts[i + d]) { D.last = D.parts[i].id; place(i, i + d); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } } else { const n = D.parts[i + d]; if (n) els.get(n.id).focus(); } } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); drop(D.parts[i]); }
    });
    const stop = () => { clearTimeout(drag.timer); cancelAnimationFrame(drag.roll); drag = null; };
    function lift() { // the box comes off the row
      const all = D.parts.map((p) => els.get(p.id)); shut(); ui.closePop();
      Object.assign(drag, { on: true, i: D.parts.findIndex((p) => p.id === drag.id), box: all.map((e) => [e.offsetLeft, e.offsetWidth]), all, scroll: strip.scrollLeft }); drag.to = drag.i;
      try { strip.setPointerCapture(drag.pointer); } catch (err) { /* the finger is gone already */ }
      line.classList.add('moving'); all[drag.i].classList.add('held'); roll();
    }
    // The edge between two boxes, by the one at its left. While it is pulled only these two change, a bar at a time.
    const reach = (touch) => (touch ? 11 : 7);
    const edgeAt = (x, far) => { x -= line.getBoundingClientRect().left; return D ? D.parts.findIndex((p, i) => { const e = els.get(p.id); return i < D.parts.length - 1 && Math.abs(e.offsetLeft + e.offsetWidth + GAP / 2 - x) <= far; }) : -1; };
    /** Shows the handle of an edge; -1: of none. */
    function near(i) { const e = i >= 0 && els.get(D.parts[i].id); edge.hidden = !e; if (!e) return; const p = D.parts[i + 1]; edge.title = D.pin && D.pin.id === p.id ? `Locked: ${nameOf(p.tag)} starts exactly at ${M.fmtTenths(D.pin.t)}. Drag it away to unlock it` : 'Drag to make one longer and the other shorter. On the white line it locks to that second'; edge.style.left = `${e.offsetLeft + e.offsetWidth + GAP / 2}px`; }
    function grip() {
      const i = drag.edge, held = D.pin && D.pin.id === D.parts[i + 1].id ? D.pin : null; if (held) D.pin = null; // a locked edge lets go of its second; put() gives it back
      const { bars, over } = dealt(), { bar, bpm } = grid(), W = widths(bars), a = bars[i], w = W[i], both = w + W[i + 1], all = a + bars[i + 1], least = Math.min(26, w, W[i + 1]), before = bars.slice(0, i).reduce((x, y) => x + y, 0), more = Math.max(6, w / a);
      shut(); ui.closePop();
      const wide = (n) => (n <= a ? (a > 1 ? least + ((w - least) * (n - 1)) / (a - 1) : w) : over ? w + (n - a) * more : all - 1 > a ? w + ((both - least - w) * (n - a)) / (all - 1 - a) : w); // how wide the left box is with n bars: right under the hand all the way
      const at = (n) => OFFSET + (before + n) * bar, from = over || !o.line ? -1 : o.line(), aim = from > 0 ? Math.round(from * 1000) / 1000 : held ? held.t : -1, here = aim > 0 ? (aim - OFFSET) / bar - before : -1, star = Math.round(here); // the playhead, in bars of the left box
      const g = here > 0.4 && here < all - 0.4 ? F.lock(aim, D.bar0) : null, n = g ? g.pre - before : 0, fits = g && n >= 1 && n < all && (lengthNow() - aim - 1.4) / g.barSec >= D.parts.length - i - 1;
      Object.assign(drag, { on: true, a, now: a, w, both, all, over, wide, at, held, aim, here, bar, top: over ? a + Math.max(0, -over) : all - 1, star: !fits && star >= 1 && star < all ? star : -1, lock: fits ? { n, bar: g.barSec, bpm: (D.beats * 60) / g.barSec, was: bpm } : null, typed: from > 0, scroll: strip.scrollLeft, pair: [els.get(D.parts[i].id), els.get(D.parts[i + 1].id)] });
      try { strip.setPointerCapture(drag.pointer); } catch (err) { /* the finger is gone already */ }
      line.classList.add('pulling'); drag.pair.forEach((e) => e.classList.add('held')); pinned.hidden = pinned.hidden || !!held;
      pin.hidden = !(here > 0.4 && here < all - 0.4); if (!pin.hidden) pin.style.left = `${drag.pair[0].offsetLeft + wide(here) + GAP / 2}px`;
      tug(true); roll();
    }
    function tug(first) {
      const d = drag, x = d.w + d.x - d.from + strip.scrollLeft - d.scroll, hold = (k) => Math.min(8, Math.abs(d.wide(k) - d.wide(k > 1 ? k - 1 : k + 1)) * 0.6); let n = d.now, best = Infinity;
      for (let k = 1; k <= d.top; k++) { const far = Math.abs(d.wide(k) - x) - (k === d.star ? hold(k) : 0); if (far < best) { best = far; n = k; } }
      if (d.lock && Math.abs(d.wide(d.here) - x) - hold(Math.max(1, Math.round(d.here))) <= best) n = 'line'; // the white line itself, between two bars: it holds on a little
      if (n === d.now && !first) return; d.now = n;
      const [p, q] = [D.parts[d.edge], D.parts[d.edge + 1]], l = n === 'line' ? d.lock : null, w = d.wide(l ? d.here : n), name = nameOf(q.tag);
      face(p, w, n, l && l.n * l.bar); if (!d.over) face(q, d.both - w, d.all - n, l && (d.all - l.n) * l.bar + (lastOne(q) ? D.tail : 0));
      edge.hidden = false; edge.style.left = `${d.pair[0].offsetLeft + w + GAP / 2}px`; edge.classList.toggle('star', !!l || n === d.star);
      if (o.onEdge) o.onEdge(l ? d.aim : d.at(n), l ? `${name} starts exactly at ${M.fmtTenths(d.aim)}${Math.round(l.bpm) === Math.round(l.was) ? '' : `, with ${Math.round(l.bpm)} BPM instead of ${Math.round(l.was)}`}` : `${name} starts at ${M.fmtTenths(d.at(n))}${n === d.star ? ', the closest to the white line' : ''}`);
    }
    /** An edge was let go. */
    function put(d, ok) {
      if (d.held) D.pin = d.held;
      const name = nameOf(D.parts[d.edge + 1].tag), was = grid().bpm, hit = D.hit != null && !D.pin;
      if (!ok || (d.now === d.a && !d.held && !(d.now === d.star && d.typed)) || (d.now === 'line' && d.held && Math.abs(d.held.t - d.aim) < 0.001)) { draw(); return; }
      if (d.now === 'line') {
        if (cutAt(d.edge, d.lock.n, d.aim)) ui.toast(`${name} will start exactly at ${M.fmtTenths(d.aim)}. ${speed(was, D.pin.bpm)}${hit ? ' This takes the place of your big moment.' : ''} Press Regenerate to hear it.`, { ms: 9000, act: { label: 'Undo', fn: () => undo() } });
        else ui.toast(`${name} can’t start exactly there. It goes to the closest bar.`);
        return;
      }
      if (d.now === d.a && !d.held) draw(); else cut(d.edge, d.now);
      if (d.now === d.star && d.typed && Math.abs(d.at(d.now) - d.aim) > 0.06) ui.toast(`${M.fmtTenths(d.aim)} is too close to the start to lock: the song would have to play much ${d.at(d.now) > d.aim ? 'faster' : 'slower'}. ${name} starts at the closest bar, ${M.fmtTenths(d.at(d.now))}.`, { ms: 7000 });
      else if (d.held) ui.toast(`${name} isn’t locked any more. ${speed(was, D.bpm).replace(' for it', '')}`);
    }
    /** At the edge of a row that is longer than the screen, it moves along. */
    function roll() { if (!drag || !drag.on) return; const r = strip.getBoundingClientRect(), v = drag.x > r.right - 36 ? drag.x - r.right + 36 : drag.x < r.left + 36 ? drag.x - r.left - 36 : 0; if (v && strip.scrollWidth > strip.clientWidth + 1 && !(drag.wide && drag.now === (v > 0 ? drag.top : 1))) { strip.scrollLeft += M.clamp(v, -36, 36) * 0.35; if (drag.wide) tug(); else carry(); } drag.roll = requestAnimationFrame(roll); }
    function carry() {
      const { i, all, box: at } = drag, [l, w] = at[i], dx = M.clamp(drag.x - drag.from + strip.scrollLeft - drag.scroll, -l, at[at.length - 1][0] + at[at.length - 1][1] - l - w), a = l + dx, z = a + w;
      drag.to = i + at.filter(([x, y], j) => j > i && z > x + y / 2).length - at.filter(([x, y], j) => j < i && a < x + y / 2).length;
      all.forEach((e, j) => { e.style.transform = j === i ? `translateX(${dx.toFixed(1)}px)` : j > i && j <= drag.to ? `translateX(${-(w + GAP)}px)` : j < i && j >= drag.to ? `translateX(${w + GAP}px)` : ''; });
    }
    strip.addEventListener('pointerdown', (e) => {
      skip = false; const b = e.target.closest('.or-b'), touch = e.pointerType !== 'mouse', at = edgeAt(e.clientX, reach(touch)); if ((!b && at < 0) || e.button || drag) return;
      drag = { id: b && +b.dataset.id, edge: at, from: e.clientX, x: e.clientX, y: e.clientY, pointer: e.pointerId, touch };
      if (drag.touch) drag.timer = setTimeout(() => { if (drag && !drag.on) { if (drag.edge >= 0) grip(); else { lift(); carry(); } if (navigator.vibrate) navigator.vibrate(12); } }, 240);
    });
    strip.addEventListener('pointermove', (e) => {
      if (!drag && e.pointerType === 'mouse') near(edgeAt(e.clientX, reach()));
      if (!drag || e.pointerId !== drag.pointer) return; const far = Math.hypot(e.clientX - drag.from, e.clientY - drag.y);
      if (!drag.on) { if (drag.touch) { if (far > 8) stop(); return; } if (Math.abs(e.clientX - drag.from) < (drag.edge >= 0 ? 2 : 4)) return; if (drag.edge >= 0) grip(); else lift(); }
      drag.x = e.clientX; if (drag.wide) tug(); else carry();
    });
    strip.addEventListener('pointerleave', () => { if (!drag) near(-1); });
    const up = (e) => {
      if (!drag || e.pointerId !== drag.pointer) return; const d = drag; stop(); if (!d.on) return;
      skip = e.type === 'pointerup'; setTimeout(() => { skip = false; }, 60);
      if (d.wide) { // an edge
        line.classList.remove('pulling'); d.pair.forEach((x) => x.classList.remove('held')); edge.classList.remove('star'); pin.hidden = true; if (o.onEdge) o.onEdge(null);
        put(d, e.type === 'pointerup'); return;
      }
      line.classList.add('still'); line.classList.remove('moving'); d.all.forEach((x) => { x.style.transform = ''; x.classList.remove('held'); });
      if (e.type === 'pointerup' && d.to !== d.i) { D.last = d.id; place(d.i, d.to); }
      void line.offsetWidth; line.classList.remove('still');
    };
    strip.addEventListener('pointerup', up); strip.addEventListener('pointercancel', up);
    strip.addEventListener('touchmove', (e) => { if (drag && drag.on) e.preventDefault(); }, { passive: false }); // while a box is held, the row stays where it is
    strip.addEventListener('contextmenu', (e) => { if (M.TOUCH) e.preventDefault(); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag && drag.on) { e.preventDefault(); e.stopPropagation(); up({ type: 'cancel', pointerId: drag.pointer }); } }, true);
    let wide = 0; new ResizeObserver(() => { const w = strip.clientWidth; if (w && Math.abs(w - wide) > 0.5) { wide = w; if (drag) up({ type: 'cancel', pointerId: drag.pointer }); draw(true); } }).observe(strip);
    ui.painters.add(frame);
    return { show(song, t, whose) { show(song, t, whose); D.times = song.sections.map((s, i) => (i ? s.time : 0)); lit = -2; }, undo, clear() { D = null; past = []; future = []; M.store.drop(KEEP); }, get dirty() { return dirty(); }, get canUndo() { return past.length > 0; }, get canRedo() { return future.length > 0; } };
  };
})();
