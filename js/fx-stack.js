/* The stack: several sound effects on top of each other, as one new sound. Every effect has a row of its own, like the instruments
   of a song. Everything is placed around one moment, the hit: a riser ends on it, a boom starts on it. What comes out goes onto a
   timeline, onto a song or into a file as a single sound that lands on that moment. The Effects page (effects.js) shows it below
   its list, and its side panel changes whichever effect of the stack is chosen. */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, FX = MG.fx, desk = MG.desk, F = MG.fxSong, now = MG.now, ui = MG.ui, { esc, $, $$ } = ui, { icon } = MG, { KINDS } = FX, { clamp } = M;
  const said = (n) => (n < 10 ? n.toFixed(2) : n.toFixed(1)) + ' s';
  const MOST = 24, FAR = 60, B36 = '0123456789abcdefghijklmnopqrstuvwxyz', cent = (t) => Math.round(t * 100) / 100, HERE = { keyPc: null, duration: 1e6 };
  /** What has to be made for one effect of a stack. */
  const specOf = (c) => { const s = F.specOf(c, HERE); if (c.r != null && F.facts(c.k).keyed) { s.root = c.r; s.minor = c.m; } return s; };

  // ------------------------------------------------------------------ what a stack is
  /** One effect of a stack. t: the second it lands on, or starts at if it repeats; 0 is the hit, before it is negative. off: not heard. r, m: the key it is in, if one was chosen. v: versions that were tried. o: its turn, once rows were moved. */
  function clip(c) {
    const x = c && F.clean([Object.assign({}, c, { t: 0 })])[0]; if (!x) return null;
    return Object.assign(x, Number.isInteger(c.o) ? { o: clamp(c.o, 0, MOST) } : {}, { t: cent(clamp(+c.t || 0, -FAR, FAR)), off: !!c.off, r: Number.isInteger(c.r) ? ((c.r % 12) + 12) % 12 : null, m: !!c.m, v: (Array.isArray(c.v) ? c.v : []).filter((s) => s > 0).slice(-8) });
  }
  const clean = (s) => ({ id: String((s && s.id) || '').slice(0, 20), name: String((s && s.name) || '').slice(0, 40), tune: !s || s.tune !== false, clips: (s && Array.isArray(s.clips) ? s.clips : []).map(clip).filter(Boolean).slice(0, MOST) });
  const empty = () => clean(null);
  /** In the order they were put on, wherever their rows are now: moving a row never changes what is heard, nor the name. */
  const inTurn = (list, of = (x) => x) => { const turn = (x) => (of(x).o == null ? MOST : of(x).o); return list.slice().sort((a, b) => turn(a) - turn(b)); };
  /** The same sounds in the same places, whatever they are called. */
  const gist = (s) => JSON.stringify([s.tune, s.clips.map((c) => [c.k, c.s, c.n, c.g, c.t, c.off, desk.keyOf(specOf(c))].concat(c.a || c.z ? [c.a || 0, c.z || 0] : [])), inTurn(s.clips).map((c) => s.clips.indexOf(c))]);
  /** What it is called as long as nobody gave it a name: after the ones that say most about it. */
  function nameOf(s) {
    if (s.name) return s.name; if (!s.clips.length) return 'New stack';
    const names = [...new Set(inTurn(s.clips).map((c) => KINDS[c.k].name))]; return names.slice(0, 2).join(' + ') + (names.length > 2 ? ` + ${names.length - 2}` : '');
  }
  /** From where to where an effect is heard. x: the finished sound, if there is one. */
  function spanOf(c, x) {
    if (KINDS[c.k].loop) return { at: c.t, sec: Math.max(0.2, c.n || F.facts(c.k).sec), lead: 0 };
    const { lead, sec } = F.heard(c, x); return { at: c.t - lead, sec, lead };
  }

  // ------------------------------------------------------------------ putting it together
  const midi = (hz) => 69 + 12 * Math.log2(hz / 440), hzOf = (m) => 440 * Math.pow(2, (m - 69) / 12), pcOf = (hz) => ((Math.round(midi(hz)) % 12) + 12) % 12;
  /** The deep tone that everything is tuned to: the strongest one. Two of them side by side would throb and turn to mud. */
  function anchorOf(list) {
    const deep = list.filter((r) => r.x.deep && r.x.lows > 1).sort((a, b) => (b.spec.root != null) - (a.spec.root != null) || b.x.lows * b.g * b.g - a.x.lows * a.g * a.g)[0]; if (deep) return { i: deep.i, hz: deep.x.deep };
    const tone = inTurn(list, (r) => r.c).find((r) => r.x.note != null); return tone ? { i: tone.i, hz: hzOf(24 + tone.x.note) } : null;
  }
  const apart = (x, hz) => { if (x.deep) { const d = Math.log2(x.deep / hz); if (Math.abs(d - Math.round(d)) > 0.004) return true; } return x.note != null && x.note !== pcOf(hz); };
  /** Every effect that is on, finished and in its place. */
  async function runsOf(s) {
    const list = s.clips.map((c, i) => ({ c, i, spec: specOf(c), g: Math.pow(c.g / 100, 2) })).filter((r) => !r.c.off);
    await Promise.all(list.map(async (r) => { r.x = await desk.get(r.spec); }));
    const key = s.tune && list.length > 1 ? anchorOf(list) : null;
    if (key) await Promise.all(list.map(async (r) => { if (r.i !== key.i && r.spec.root == null && apart(r.x, key.hz)) { r.spec = Object.assign({ deep: key.hz }, r.spec); r.x = await desk.get(r.spec); } }));
    for (const r of list) { r.x = F.cut(r.x, r.c); Object.assign(r, spanOf(r.c, r.x)); }
    return list;
  }
  const mixOf = (runs) => { const b = FX.blend(runs.map((r) => ({ x: r.x, at: r.at, g: r.g, sec: r.sec }))); return desk.wrap(Object.assign(b, desk.facts(b, FX.look))); };
  /** Each effect as a sound of its own that starts together with the whole stack and is as loud as it is in there. */
  function stemsOf(runs) {
    const all = FX.blend(runs.map((r) => ({ x: r.x, at: r.at, g: r.g, sec: r.sec }))), start = -all.lead;
    return runs.map((r) => { const b = FX.blend([{ x: r.x, at: r.at - start, g: r.g * all.gain, sec: r.sec }]); return { name: KINDS[r.c.k].name, x: desk.wrap(Object.assign(b, { look: null, power: null })), lead: all.lead }; });
  }

  /** The two ends of a block, to pull. */
  const grips = (c) => ['l', 'r'].map((e) => `<u class="${e}${(e === 'l' ? c.a : c.z) ? ' cut' : ''}" title="${KINDS[c.k].loop ? 'Drag: longer or shorter' : `Drag to crop. Double-click brings it all back${e === 'l' && stretchy(c) ? '. Shift-drag makes it longer or shorter' : ''}`}"></u>`).join('');
  /** Leads up to its moment, and can take its time for that. */
  const stretchy = (c) => F.rises(c.k) && F.facts(c.k).long;
  /** Tells whether an end was pressed twice in a row; a press redraws the blocks, so the browser itself can't. cropped(d): whether there is anything to bring back. */
  function twoPresses(cropped) { let was = '', at = 0; return (d) => { const t = Date.now(), same = was === d.i + d.grip && t - at < 450; was = same ? '' : d.i + d.grip; at = t; return same && !!cropped(d); }; }
  /** While an end is pulled: the picture stays where it is and the block opens or closes over it, with all of the sound faintly behind it. from, to: all of it, in pixels. Gives back what puts the block somewhere. */
  function peel(b, picture, from, to) {
    const all = document.createElement('div'), s = $('span', b), i = $('i', b), key = i ? b.offsetLeft + i.offsetLeft : 0; all.className = 'fc-all'; all.innerHTML = `<span style="top:${s.offsetTop}px;height:${s.offsetHeight}px">${picture}</span>`;
    Object.assign(all.style, { left: from + 'px', width: to - from + 'px', top: b.offsetTop + 'px', height: b.offsetHeight + 'px' }); b.before(all); s.innerHTML = picture;
    return (l, r) => { b.style.left = l + 'px'; b.style.width = r - l + 'px'; Object.assign(s.style, { left: from - l + 'px', right: 'auto', width: to - from + 'px', clipPath: `inset(0 ${Math.max(0, to - r)}px 0 ${Math.max(0, l - from)}px)` }); if (i) { i.style.left = key - l + 'px'; i.style.opacity = key > l && key < r ? 1 : 0; } };
  }

  /** Whether what was made for this one (r) is still what it is, tuned or not. */
  const holds = (r, c) => !!(r && r.x && r.c.k === c.k && desk.keyOf(Object.assign({}, r.spec, { deep: 0 })) === desk.keyOf(specOf(c)));

  // ------------------------------------------------------------------ to start with
  const off = (...parts) => FX.writeMix(Object.fromEntries(parts.map((p) => [p, 0])));
  const START = [ // [name, what is on it, what it is for]
    ['Riser into boom', [['riser', 3, 0, 80, { n: 4 }], ['revcym', 2, 0, 70, { n: 2 }], ['subdrop', 1, 0, 85], ['boom', 1, 0, 100]], 'hit'],
    ['Drum build, then the boom', [['dfest', 1, 0, 90, { n: 8 }], ['kfull', 1, 0, 100]], 'hit'],
    ['Deepest impact', [['subhit', 1, 0, 100, { p: { punch: 3 } }], ['impact', 1, 0, 90, { p: { mix: off('metal', 'crack') } }], ['distant', 2, 0.02, 65]], 'hit'],
    ['Suck, silence, drop', [['suck', 1, -0.35, 85], ['drop808', 1, 0, 100], ['gburst', 1, 0, 60], ['crash', 1, 0, 45]], 'hit'],
    ['Title reveal', [['whoosh', 2, 0, 80], ['darkbraam', 1, 0, 90], ['gshards', 1, 0.05, 55], ['subhit', 1, 0, 80]], 'word'],
    ['Punch zoom, heavier', [['zpunch', 1, 0, 100], ['punchline', 1, 0, 70], ['whippan', 1, 0, 60]], 'move'],
    ['Metal and grain', [['mriser', 1, 0, 75, { n: 3 }], ['griser', 1, 0, 70, { n: 3 }], ['cdrop', 1, 0, 90], ['metal', 1, 0, 65]], 'hit'],
    ['Tick, tick, boom', [['clock', 1, -4, 70, { n: 3.6 }], ['tension', 1, 0, 60, { n: 4 }], ['darkbraam', 1, 0, 90], ['subdrop', 1, 0, 80]], 'hit'],
    ['Soft logo', [['glassup', 1, 0, 80, { n: 1.5 }], ['airy', 1, 0, 85], ['swell', 1, 0, 80, { n: 1.8 }], ['magic', 1, 0.05, 80]], 'word'],
    ['Word slam', [['wleft', 1, 0, 80], ['wstamp', 1, 0, 100], ['subhit', 2, 0, 50], ['wdust', 1, 0.1, 45]], 'word'],
    ['Typed, then revealed', [['wtyped', 1, -0.3, 95], ['ding', 1, 0, 60], ['wglow', 1, 0, 80], ['airy', 2, 0, 55]], 'word'],
    ['Whip to the next scene', [['whippan', 2, 0, 100], ['swish', 3, -0.18, 70], ['gcuts', 1, 0.02, 45]], 'move'],
    ['Glitch cut', [['signal', 1, -0.45, 65], ['glitch', 1, 0, 100], ['zap', 1, 0, 65], ['wglitch', 1, 0.15, 65]], 'move'],
    ['Freeze frame', [['shutter', 1, 0, 110], ['gfreeze', 1, 0, 60, { p: { mix: off('bass') } }], ['whigh', 1, 0.35, 55]], 'move'],
    ['Flashback', [['tapestop', 1, -1.1, 90], ['grewind', 1, 0, 90], ['projector', 1, 0, 60, { n: 2.4 }]], 'story'],
    ['Creeping dread', [['zcreep', 1, 0, 110, { n: 6 }], ['drone', 1, -6, 80, { n: 7.5 }], ['scrape', 2, -2.5, 50]], 'story'],
    ['Jump scare', [['heart', 1, -4, 70, { n: 3.2 }], ['breathing', 1, -1.6, 60], ['scare', 1, 0, 100], ['subhit', 2, 0, 75]], 'story'],
  ].map(([name, l, use]) => ({ name, use, clips: l.map(([k, s, t, g, more]) => Object.assign({ k, s, t, g, n: null, p: {} }, more)) }));

  const USES = [['hit', 'Build and hit'], ['word', 'Words and titles'], ['move', 'Moves and cuts'], ['story', 'Moments in a story']];

  // ------------------------------------------------------------------ the area below the list
  /** o: {get state, keep(), wave(kind, x, columns), songNow(), onSel() (another one is chosen, or it changed), onSaved(), hear() (the chosen one alone), get loop, setLoop(on)} */
  function area(o) {
    const el = document.createElement('section'); el.className = 'stk'; el.setAttribute('aria-label', 'Stack');
    const St = () => o.state, S = () => St().stack, clips = () => S().clips;
    let sel = o.state.stackSel >= 0 && o.state.stack.clips[o.state.stackSel] ? o.state.stackSel : -1, solo = -1, runs = [], view = { a: -1, b: 1 }, W = 0, drag = null, turn = 0, wait = false, alone = false, last = { key: '', mix: null }, past = [], next = [], kind = '', touched = 0, scrub = null, browse = false; // scrub: the playhead is in the hand; browse: looking at the ready-made ones
    el.innerHTML = `<div class="stk-h">
        <button class="playb" data-s="play" aria-label="Play the stack"></button>
        <div class="stk-n"><input class="stk-t" maxlength="40" aria-label="Name of the stack" autocomplete="off" spellcheck="false"><p></p></div>
        <div class="stk-e"><button class="ib" data-s="loop" aria-label="Loop"></button><button class="ib" data-s="undo" aria-label="Undo" title="Undo (Ctrl Z)">${icon('undo')}</button><button class="ib" data-s="new" aria-label="New version of all of them" title="New version of all of them">${icon('dice')}</button><button class="ib" data-s="heart"></button></div>
        <div class="stk-a"><button class="btn" data-s="song">${icon('plus')}<span>Add to song</span></button>${MG.host ? `<button class="btn" data-s="files" aria-label="More ways to use it" title="More ways to use it">${icon('download')}</button><button class="btn main" data-s="put" title="The hit lands exactly on the playhead">${icon('timeline')}<span>Put at the playhead</span></button>` : `<button class="btn main" data-s="files">${icon('download')}<span>Download</span></button>`}</div>
        <button class="ib" data-s="more" aria-label="More" title="More" aria-haspopup="menu">${icon('more')}</button>
        <button class="stk-o" data-s="open"><b>Stack</b><span>Put effects on top of each other, as one sound</span>${icon('down')}</button>
      </div>
      <div class="stk-b"><div class="stk-i"><div class="stk-r" title="Press or drag to play from another place. Double-click to go back to the start"></div><div class="stk-g" role="group" aria-label="Effects in the stack"></div><i class="stk-hit"></i><i class="stk-snap" hidden></i><i class="stk-at" hidden></i><button class="stk-gr" role="slider" aria-label="Playhead" hidden></button><output class="en-tip" hidden></output></div><button class="btn stk-m" data-s="open">${icon('plus')}Add another effect</button></div>
      <div class="stk-0"><p>Put a riser, a sub and a boom on top of each other and use them as one sound. Choose an effect above and press <b>Add to stack</b>, or start with one of these and change what you like.</p>${USES.map(([id, say]) => `<div class="stk-u"><h3>${say}</h3><div>${START.map((x, i) => (x.use === id ? `<button class="btn" data-start="${i}" title="${esc(x.clips.map((c) => KINDS[c.k].name).join(', '))}">${esc(x.name)}</button>` : '')).join('')}</div></div>`).join('')}<button class="btn stk-bk" data-s="browse">${icon('left')}Back to your stack</button></div>`;
    const body = $('.stk-i', el), rows = $('.stk-g', el), ruler = $('.stk-r', el), tip = $('.en-tip', el), name = $('.stk-t', el), hitLine = $('.stk-hit', el), snapLine = $('.stk-snap', el), head = $('.stk-at', el), grab = $('.stk-gr', el);
    const X = (t) => ((t - view.a) / (view.b - view.a)) * W, T = (px) => (px / W) * (view.b - view.a);

    // ---------------------------------------------------------------- changing it
    const copy = () => JSON.parse(JSON.stringify(S()));
    /** Every change goes through here, so that it can be undone. what: the same thing moved again within a moment counts as one step. */
    function edit(fn, what = '', moving = false) {
      const t = Date.now(); if (!what || what !== kind || t - touched > 1500) { past.push([copy(), sel]); if (past.length > 60) past.shift(); } kind = what; touched = t; next = [];
      fn(S()); after(moving);
    }
    /** moving: a slider is still in the hand. */
    function after(moving) { if (sel >= clips().length) sel = -1; if (solo >= clips().length) solo = -1; o.keep(); draw(); if (!moving) o.onSel(); }
    /** Takes one more like it, but made differently. */
    function another(i) { const c = clips()[i]; if (!c) return; const s = 1 + Math.floor(Math.random() * 46654), v = (c.v.length ? c.v : [c.s]).filter((q) => q !== s).concat(s).slice(-8); edit((q) => { q.clips[i] = clip(Object.assign({}, c, { s, v })); }); play(); }
    function step(from, to) { const x = from.pop(); if (!x) return false; to.push([copy(), sel]); St().stack = clean(x[0]); sel = x[1]; solo = -1; kind = ''; if (!clips().length) quiet(); after(); return true; }
    const undo = () => step(past, next), redo = () => step(next, past);
    /** Puts an effect on the stack: it lands on the hit; one that repeats lies under all of it. */
    function add(c) {
      if (clips().length >= MOST) { ui.toast(`A stack can have up to ${MOST} effects`); return; }
      const x = clip(Object.assign({ g: 100, n: null, p: {} }, c, { t: 0 })); if (!x) return;
      if (KINDS[x.k].loop) { const on = clips().map((q, i) => spanOf(q, runs[i] && runs[i].x)), a = Math.min(0, ...on.map((q) => q.at)), b = Math.max(...on.map((q) => q.at + q.sec), on.length ? 1 : KINDS[x.k].sec[1]); x.t = cent(a); x.n = Math.round((b - a) * 10) / 10; x.g = on.length ? 60 : 100; }
      sel = -1; if (!ui.narrow()) St().stackOpen = true; edit((s) => { s.clips.push(x); }); const row = rows.lastElementChild; if (row) { row.scrollIntoView({ block: 'nearest' }); row.classList.add('fresh'); }
      if (ui.narrow() && !St().stackOpen) ui.toast(`${KINDS[x.k].name} is on your stack, ${clips().length} so far`, { act: { label: 'Open', fn: () => open(true) } });
      if (clips().length > 1) play();
    }
    /** Changes the chosen effect. done: the hand has let go. */
    function change(x, done) { const i = sel; if (i < 0) return; edit((s) => { s.clips[i] = clip(Object.assign({}, s.clips[i], x)) || s.clips[i]; }, 'clip' + i + Object.keys(x).join(), !done); if (done) again(); }
    /** After a change: plays what was heard last, the whole stack or this one alone. */
    const again = () => { if (alone && sel >= 0) o.hear(); else play(); };
    function remove(i = sel) { const c = clips()[i]; if (!c) return; sel = -1; if (solo === i) solo = -1; else if (solo > i) solo--; edit((s) => { s.clips.splice(i, 1); }); quiet(); ui.toast(`${KINDS[c.k].name} is off the stack`, { act: { label: 'Undo', fn: undo } }); }
    function twice(i = sel) { const c = clips()[i]; if (!c || clips().length >= MOST) return; const s = spanOf(c, runs[i] && runs[i].x); edit((q) => { q.clips.splice(i + 1, 0, clip(Object.assign({}, c, { t: c.t + Math.max(0.1, Math.min(1, s.sec / 4)) }))); sel = i + 1; }); play(); }
    /** Its row goes to another place, and the ones between move over. The sound stays the same, so it plays on. */
    function move(i, to) {
      to = clamp(to, 0, clips().length - 1); if (!clips()[i] || i === to) return false;
      const at = (q) => (q === i ? to : q > i && q <= to ? q - 1 : q < i && q >= to ? q + 1 : q), known = last.key === gist(S()) + solo;
      edit((s) => {
        inTurn(s.clips).forEach((c, j) => { c.o = j; }); for (const l of [s.clips, runs]) l.splice(to, 0, l.splice(i, 1)[0]); sel = at(sel); solo = at(solo);
        if (known) last = { key: gist(s) + solo, mix: last.mix, runs: last.runs.map((r) => Object.assign({}, r, { i: at(r.i) })).sort((a, b) => a.i - b.i) };
      });
      return true;
    }
    function choose(i, quietly) { if (i === sel) return; sel = i; marks(); o.keep(); if (!quietly) o.onSel(); }
    /** Another stack takes the place of this one. */
    function load(x, say) { const had = clips().length > 0; sel = solo = -1; browse = false; St().stackAt = null; St().stackOpen = true; edit(() => { St().stack = clean(x); }); if (had) ui.toast(say || `${nameOf(S())} is open`, { act: { label: 'Undo', fn: undo } }); play(); }

    // ---------------------------------------------------------------- hearing it
    /** Makes the whole of it if need be: {mix, runs}. */
    async function make(all) {
      const s = S(), key = gist(s) + (all ? -1 : solo); if (last.key === key) return last; const list = await runsOf(s); if (!list.length) return null;
      const some = all || solo < 0 ? list : list.filter((r) => r.i === solo), x = { key, runs: list, mix: mixOf(some.length ? some : list) }; last = x; return x;
    }
    /** Where the playhead rests, in seconds from the hit: where somebody put it, or else at the very beginning (null). */
    const first = () => { const l = runs.filter((r) => r.c && !r.c.off); return Math.min(0, ...l.map((r) => r.at)); }, ends = () => { const l = runs.filter((r) => r.c && !r.c.off); return Math.max(0.05, ...l.map((r) => r.at + r.sec)); };
    const pin = () => { const t = St().stackAt; return t != null && t > first() + 0.01 && t < ends() - 0.05 ? t : null; };
    function setPin(t) { const a = first(); St().stackAt = t == null || t < a + 0.02 ? null : cent(Math.min(t, ends() - 0.1)); o.keep(); }
    async function play(from = pin()) {
      if (!clips().some((c) => !c.off)) { if (clips().length) ui.toast('Every effect in the stack is off. Turn one on first.'); return; }
      const me = ++turn; now.player.unlock(); if (now.player.playing) now.player.pause(); alone = false; wait = true; state();
      try {
        const x = await make(); if (me !== turn) return; wait = false; if (!x) { state(); return; }
        for (const r of x.runs) runs[r.i] = r; desk.play(x.mix, { key: 'stack', loop: o.loop, from: from == null ? 0 : clamp(from + x.mix.lead, 0, x.mix.sec) }); draw(); if (sel >= 0) o.onSel();
      } catch (e) { if (me !== turn) return; wait = false; state(); console.error(e); ui.toast(navigator.onLine === false ? 'You’re offline, and the recordings for one of these aren’t on this device yet.' : 'That stack could not be made. Check your connection and try again.'); }
    }
    const mine = () => { const p = desk.now(); return p && p.key === 'stack' ? p : null; };
    function quiet() { turn++; wait = false; if (mine()) desk.stop(); state(); }
    const press = () => { if (mine() || wait) quiet(); else play(); };
    /** What has to be made for the chosen one, tuned like it is in the stack. */
    const spec = (i = sel) => { const c = clips()[i], r = runs[i], s = specOf(c); if (r && r.spec.deep && holds(r, c)) s.deep = r.spec.deep; return s; };

    // ---------------------------------------------------------------- drawing it
    function open(on) { St().stackOpen = on; o.keep(); draw(); }
    function draw() {
      const s = S(), n = s.clips.length, is = St().stackOpen, x = last.key === gist(s) + -1 ? last.mix : null; if (!n) browse = false;
      el.classList.toggle('open', is); el.classList.toggle('bare', !n || browse); el.classList.toggle('starters', browse); if (el.parentNode) el.parentNode.classList.toggle('stk-on', is);
      if (document.activeElement !== name) name.value = s.name; name.placeholder = nameOf(Object.assign({}, s, { name: '' })); $('.stk-o', el).setAttribute('aria-expanded', is); $('.stk-o', el).title = is ? 'Close' : 'Open';
      if (drag) return;
      const list = s.clips.map((c, i) => { const r = runs[i], ok = holds(r, c), had = F.cut(ok ? r.x : desk.peek(specOf(c)), c); return Object.assign({ c, i, x: had, spec: ok ? r.spec : specOf(c) }, spanOf(c, had)); }); runs = list;
      const a = Math.min(-0.3, ...list.map((r) => r.at)), b = Math.max(0.7, ...list.map((r) => r.at + r.sec)); view = { a: a - (b - a) * 0.03, b: b + (b - a) * 0.03 };
      $('.stk-n p', el).textContent = n ? `${n} ${n === 1 ? 'effect' : 'effects'} · ${(Math.max(0.05, ...list.filter((r) => !r.c.off).map((r) => r.at + r.sec)) - Math.min(0, ...list.filter((r) => !r.c.off).map((r) => r.at))).toFixed(1)} s${x && x.gain < 0.42 ? ' · very full' : ''}` : '';
      const had = el.contains(document.activeElement) && document.activeElement.closest('[data-i]'), focus = had && [had.dataset.i, ['data-m', 'data-o', 'data-nm', 'data-d', 'data-g'].find((q) => document.activeElement.hasAttribute(q)) || 'data-c'];
      rows.innerHTML = s.clips.map((c, i) => `<div class="stk-row" data-i="${i}">${n > 1 ? `<button class="stk-mv" data-g aria-label="Move ${esc(KINDS[c.k].name)}, row ${i + 1} of ${n}" title="Drag up or down to move this row" aria-haspopup="menu"></button>` : ''}<div class="stk-k"><button class="stk-nm" data-nm title="Change this one">${esc(KINDS[c.k].name)}</button><button class="ib" data-m aria-pressed="${c.off}" aria-label="${c.off ? 'Turn on' : 'Turn off'} ${esc(KINDS[c.k].name)}" title="${c.off ? 'Turn on' : 'Turn off'}">${icon(c.off ? 'muted' : 'volume')}</button><button class="ib" data-o aria-label="Hear only ${esc(KINDS[c.k].name)}" title="Hear only this one">${icon('solo')}</button><button class="ib" data-d aria-label="More for ${esc(KINDS[c.k].name)}" title="Duplicate, and more" aria-haspopup="menu">${icon('more')}</button></div><div class="stk-l"><button class="fc${KINDS[c.k].loop ? ' loop' : ''}" data-c aria-label="${esc(KINDS[c.k].name)}"><span></span><i></i>${grips(c)}</button></div></div>`).join('');
      if (focus) { const f = $(`[data-i="${Math.min(+focus[0], n - 1)}"] [${focus[1]}]`, rows); if (f) f.focus({ preventScroll: true }); }
      place(); marks(); state();
    }
    const where = (t) => (Math.abs(t) < 0.005 ? 'on the hit' : `${Math.abs(t).toFixed(2)} s ${t < 0 ? 'before' : 'after'} the hit`);
    /** Puts everything at its second. */
    function place() {
      const lane = $('.stk-l', rows); W = lane ? lane.clientWidth : 0; if (!W) return; const left = lane.getBoundingClientRect().left - body.getBoundingClientRect().left; el.style.setProperty('--left', left + 'px');
      runs.forEach((r, i) => {
        const b = $(`[data-i="${i}"] .fc`, rows); if (!b) return; const l = X(r.at), w = Math.max(14, X(r.at + r.sec) - l), key = X(r.at + r.lead) - l;
        b.style.left = l.toFixed(1) + 'px'; b.style.width = w.toFixed(1) + 'px'; b.style.setProperty('--g', (0.4 + r.c.g / 200).toFixed(2)); const cols = clamp(Math.round(w / 4), 6, 140), was = `${r.c.k}/${r.c.s}/${cols}/${r.c.a}/${r.c.z}/${r.x ? desk.keyOf(r.spec) : ''}`;
        if (b.dataset.was !== was) { b.dataset.was = was; $('span', b).innerHTML = o.wave(r.c.k, r.x, cols, F.heard(r.c, r.x)); } const line = $('i', b); line.style.left = key.toFixed(1) + 'px'; line.hidden = key < 3 || key > w + 1; b.classList.toggle('tiny', w < 30); b.title = `${KINDS[r.c.k].name}: ${KINDS[r.c.k].loop ? 'starts' : 'lands'} ${where(r.c.t)}`; b.setAttribute('aria-label', b.title);
      });
      const per = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 20].find((s) => X(view.a + s) >= 52) || 30, marksAt = []; for (let t = Math.ceil(view.a / per) * per; t < view.b; t += per) { const u = cent(t); if (Math.abs(X(u) - X(0)) > 30 || Math.abs(u) < 0.001) marksAt.push(u); }
      ruler.innerHTML = marksAt.map((t) => `<span class="${t ? '' : 'z'}" style="left:${X(t).toFixed(1)}px">${t ? `${t < 0 ? '−' : '+'}${Math.abs(t)} s` : 'Hit'}</span>`).join(''); hitLine.style.left = left + X(0) + 'px'; frame();
    }
    function marks() {
      St().stackSel = sel;
      $$('.stk-row', rows).forEach((r, i) => { const c = clips()[i]; r.classList.toggle('on', i === sel); r.classList.toggle('off', !!c && (c.off || (solo >= 0 && solo !== i))); $('[data-o]', r).setAttribute('aria-pressed', solo === i); $('.fc', r).classList.toggle('on', i === sel); });
      const s = S(), kept = St().stacks.some((x) => x.id === s.id && gist(clean(x)) === gist(s)), h = $('[data-s=heart]', el); h.innerHTML = icon(kept ? 'hearted' : 'heart'); h.setAttribute('aria-pressed', kept); h.setAttribute('aria-label', kept ? 'Saved' : 'Save this stack'); h.title = kept ? 'Saved' : 'Save this stack';
      const song = o.songNow(), b = $('[data-s=song]', el); b.disabled = !song; b.title = song ? `Put them all on ${song.name}, in Create` : 'Make a song first, or play one'; $('[data-s=undo]', el).disabled = !past.length;
      const l = $('[data-s=loop]', el); if (!l.innerHTML) l.innerHTML = icon('loop'); l.setAttribute('aria-pressed', !!o.loop); l.title = o.loop ? 'Looping. Press to play it once (L)' : 'Loop (L)';
    }
    function state() { const p = mine(), b = $('[data-s=play]', el), is = wait ? 'wait' : p ? 'stop' : 'play'; if (b.dataset.is !== is) { b.dataset.is = is; b.innerHTML = wait ? '<span class="spin"></span>' : icon(is); b.setAttribute('aria-label', p ? 'Stop' : 'Play the stack'); } ui.poke(); }
    const leftOf = () => parseFloat(el.style.getPropertyValue('--left')) || 0;
    /** Puts the playhead at a second. */
    function stand(t) { const x = clamp(leftOf() + X(t), leftOf(), body.clientWidth - 1); head.style.left = grab.style.left = x.toFixed(1) + 'px'; }
    function frame() {
      const p = desk.now(), one = p && p.key === 'page' && runs[sel], on = p && (p.key === 'stack' || one), show = St().stackOpen && !browse && clips().length > 0 && W > 0;
      head.hidden = grab.hidden = !show; if (!show) { if (p && p.key === 'stack') ui.poke(); return; }
      if (scrub) return; const rest = pin(), t = !on ? (rest == null ? first() : rest) : one ? one.c.t - p.x.lead + p.p * p.x.sec : p.p * p.x.sec - p.x.lead;
      el.classList.toggle('far', !!on || rest != null); stand(t); if (on) ui.poke(); else { grab.setAttribute('aria-valuemin', first()); grab.setAttribute('aria-valuemax', cent(ends())); grab.setAttribute('aria-valuenow', cent(t)); grab.setAttribute('aria-valuetext', where(t)); }
    }

    // ---------------------------------------------------------------- hands on
    /** The nearest place where it lines up with something: the hit, or where another one lands, starts or ends. */
    function snap(i, t) {
      const r = runs[i], own = (KINDS[r.c.k].loop || r.lead < 0 || r.lead > r.sec ? [] : [0]).concat(-r.lead, r.sec - r.lead), to = [0]; runs.forEach((q, j) => { if (j !== i && !q.c.off) to.push(q.c.t, q.at, q.at + q.sec); });
      let best = null; own.forEach((d, j) => { for (const x of to) { const far = Math.abs(X(t + d) - X(x)) + j * 1.5; if (far < 7 && (!best || far < best.far)) best = { far, t: x - d, at: x }; } }); return best;
    }
    const pane = body.parentNode; let late = 0; // the part that scrolls; when a row was let go, for the click that comes right after
    /** A row in the hand: it follows, the others make room, and the list scrolls along when the hand is at its edge. */
    function lift(e) {
      const d = drag; d.y = e.clientY; if (d.all) { carry(); return; } const all = $$('.stk-row', rows);
      Object.assign(d, { all, step: all[1].offsetTop - all[0].offsetTop, top: pane.scrollTop, goes: d.i, moved: true }); all[d.i].setPointerCapture(e.pointerId); el.classList.add('lift'); all[d.i].classList.add('up'); carry(); edge();
    }
    function carry() {
      const d = drag, y = clamp(d.y - d.y0 + pane.scrollTop - d.top, -d.i * d.step, (d.all.length - 1 - d.i) * d.step); d.goes = d.i + Math.round(y / d.step);
      d.all.forEach((r, j) => { r.style.transform = j === d.i ? `translateY(${y.toFixed(1)}px)` : j > d.i && j <= d.goes ? `translateY(${-d.step}px)` : j < d.i && j >= d.goes ? `translateY(${d.step}px)` : ''; });
    }
    function edge() {
      const d = drag; if (!d || !d.all) return; const b = pane.getBoundingClientRect(), up = b.top + ruler.offsetHeight + 16 - d.y, down = d.y - b.bottom + 28, v = up > 0 ? -Math.min(9, 1 + up / 5) : down > 0 ? Math.min(9, 1 + down / 5) : 0;
      if (v) { const was = pane.scrollTop; pane.scrollTop += v; if (pane.scrollTop !== was) carry(); } requestAnimationFrame(edge);
    }
    /** Puts the keyboard on a row. */
    const reach = (i, on = 'data-c') => { const x = $(`[data-i="${i}"] [${on}]`, rows); if (x) { x.focus({ preventScroll: true }); x.closest('.stk-row').scrollIntoView({ block: 'nearest' }); } };
    rows.addEventListener('pointerdown', (e) => {
      if (e.button || drag) return; const h = e.target.closest('.stk-mv') || (e.pointerType === 'mouse' && clips().length > 1 && e.target.closest('.stk-nm')); // (a finger on a name scrolls the list)
      if (h) { drag = { i: +h.closest('[data-i]').dataset.i, y0: e.clientY, held: h, moved: false }; h.setPointerCapture(e.pointerId); return; }
      const b = e.target.closest('.fc'); if (!b) return; const i = +b.closest('[data-i]').dataset.i, r = runs[i];
      drag = { i, b, x: e.clientX, y0: e.clientY, t: r.c.t, n: r.c.n, grip: e.target.matches('u') ? e.target.className[0] : '', moved: false, to: null }; drag.stretch = drag.grip === 'l' && e.shiftKey && stretchy(r.c); b.setPointerCapture(e.pointerId); e.preventDefault(); b.focus({ preventScroll: true });
    });
    rows.addEventListener('pointermove', (e) => {
      if (!drag) return; const far = Math.abs(e.clientY - drag.y0);
      if (drag.all || (drag.held ? far > 3 : !drag.moved && !drag.grip && clips().length > 1 && far > 4 && far > Math.abs(e.clientX - drag.x))) { lift(e); return; } if (drag.held) return; // up or down: to another row; sideways: to another second
      const { i, b, grip } = drag, r = runs[i], d = T(e.clientX - drag.x); if (!drag.moved && Math.abs(e.clientX - drag.x) < 3) return; drag.moved = true; b.classList.add('drag');
      let line = null, t = drag.t, text;
      let edge = t; const near = (p) => (e.altKey ? null : [0, pin()].concat(...runs.map((q, j) => (j === i ? [] : [q.at, q.at + q.sec, q.c.t]))).find((x) => x != null && Math.abs(X(x) - X(p)) < 6)); // an end lines up with the hit, the playhead and the other effects
      if (drag.stretch) { // a riser made longer or shorter: another sound
        const [lo, hi] = F.range(r.c.k), was = drag.n || r.lead + (r.c.a || 0), m = near(t - was + d); let n = clamp(was - d, lo, hi); if (m != null && t - m >= lo && t - m <= hi) { n = t - m; line = m; } n = Math.round(n * 10) / 10; drag.to = { n }; edge = t - n;
        b.style.left = X(edge) + 'px'; b.style.width = Math.max(14, X(n) - X(0) + X(r.sec) - X(r.lead)) + 'px'; text = `${n.toFixed(1)} s`;
      } else if (grip) { // cropped, or uncovered again; one that repeats starts or stops there
        const loop = KINDS[r.c.k].loop, p = (grip === 'l' ? r.at : r.at + r.sec) + d, m = near(p), h = F.heard(r.c, r.x); drag.to = F.pull(r.c, r.x, grip, m == null ? p : m); const y = Object.assign({}, r.c, drag.to), s = spanOf(y, r.x); edge = grip === 'l' ? s.at : s.at + s.sec; if (m != null && Math.abs(edge - m) < 0.06) line = m;
        if (!loop && !drag.peel) drag.peel = peel(b, o.wave(r.c.k, r.x && (r.x.whole || r.x), clamp(Math.round((X(h.all) - X(0)) / 4), 6, 140)), X(r.at - h.a), X(r.at - h.a + h.all)); if (loop) { b.style.left = X(s.at) + 'px'; b.style.width = X(s.sec) - X(0) + 'px'; } else drag.peel(X(s.at), X(s.at + s.sec)); text = said(s.sec) + (loop || s.sec > h.all - 0.002 ? '' : `</b><span>of ${said(h.all)}</span><b>`);
      } else { t = clamp(drag.t + d, -FAR, FAR); const s = e.altKey ? null : snap(i, t); if (s) { t = s.t; line = s.at; } t = cent(t); drag.to = { t }; edge = t; b.style.left = X(t - r.lead) + 'px'; text = Math.abs(t) < 0.005 ? 'On the hit' : `${t < 0 ? '−' : '+'}${Math.abs(t).toFixed(2)} s`; }
      const left = parseFloat(el.style.getPropertyValue('--left')); snapLine.hidden = line == null; if (line != null) snapLine.style.left = left + X(line) + 'px';
      tip.hidden = false; tip.innerHTML = `<b>${text}</b>`; tip.style.left = clamp(left + X(edge) - tip.offsetWidth / 2, 0, body.clientWidth - tip.offsetWidth) + 'px'; tip.style.top = Math.max(0, b.getBoundingClientRect().top - body.getBoundingClientRect().top - 30) + 'px';
    });
    /** The second press on an end within a moment: all of it again. */
    const ends2 = twoPresses((d) => clips()[d.i] && (clips()[d.i].a || clips()[d.i].z));
    const uncrop = (i) => { edit((s) => { s.clips[i] = clip(Object.assign({}, s.clips[i], { a: 0, z: 0 })); }); play(); };
    const up = (e) => {
      if (!drag) return; const d = drag; drag = null; tip.hidden = snapLine.hidden = true; if (d.b) d.b.classList.remove('drag');
      if (d.all) { const no = e.type === 'pointercancel', on = d.b ? 'data-c' : d.held.matches('.stk-mv') ? 'data-g' : 'data-nm'; late = Date.now(); el.classList.remove('lift'); if (no || !move(d.i, d.goes)) draw(); reach(no ? d.i : d.goes, on); return; }
      if (d.held) return;
      if (e.type === 'pointercancel') { draw(); return; }
      if (!d.moved && d.grip && ends2(d)) { uncrop(d.i); return; }
      if (!d.moved || !d.to) { const same = sel === d.i; choose(d.i); alone = true; if (same && desk.now() && desk.now().key === 'page') desk.stop(); else o.hear(); return; }
      edit((s) => { s.clips[d.i] = clip(Object.assign({}, s.clips[d.i], d.to)); }); play();
    };
    rows.addEventListener('pointerup', up); rows.addEventListener('pointercancel', up);
    rows.addEventListener('click', (e) => {
      const b = e.target.closest('button'), r = b && b.closest('[data-i]'); if (!r || Date.now() - late < 60) return; const i = +r.dataset.i;
      if ('m' in b.dataset) { edit((s) => { s.clips[i].off = !s.clips[i].off; }); if (mine() || wait) { if (clips().some((c) => !c.off)) play(); else quiet(); } } else if ('o' in b.dataset) { solo = solo === i ? -1 : i; marks(); play(); } else if ('d' in b.dataset || 'g' in b.dataset) rowMenu(b, i); else if ('nm' in b.dataset) { if (sel === i) choose(-1); else { choose(i); alone = true; o.hear(); } } else if ('c' in b.dataset && !e.detail) { choose(i); alone = true; o.hear(); } // (no detail: pressed with the keyboard)
    });
    rows.addEventListener('keydown', (e) => {
      const b = e.target.closest('.fc, .stk-mv'), v = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!b || e.ctrlKey || e.metaKey) return; const i = +b.closest('[data-i]').dataset.i, go = (j) => reach(j);
      if (v && (e.altKey || b.matches('.stk-mv'))) { if (move(i, i + v)) reach(i + v, b.matches('.fc') ? 'data-c' : 'data-g'); } else if (b.matches('.stk-mv')) return; else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') go(i + (e.key === 'ArrowDown' ? 1 : -1)); else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const d = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 0.01 : 0.1); edit((s) => { s.clips[i] = clip(Object.assign({}, s.clips[i], { t: s.clips[i].t + d })); }, 'move' + i); clearTimeout(place.t); place.t = setTimeout(() => play(), 350); } else return;
      e.preventDefault(); e.stopPropagation();
    });
    // the playhead: take it by its handle, its line, or anywhere on the ruler, and it plays on from where it is let go
    const secondAt = (e, off = 0) => { let t = clamp(view.a + T(e.clientX - off - ruler.getBoundingClientRect().left), first(), ends() - 0.1); if (!e.altKey) { const near = [0].concat(...runs.filter((r) => !r.c.off).map((r) => [r.at, r.c.t])).filter((x) => Math.abs(X(x) - X(t)) < 5).sort((a, b) => Math.abs(a - t) - Math.abs(b - t))[0]; if (near != null) t = near; } return t; };
    function take(e) {
      if (e.button > 0 || !clips().length || drag || (e.currentTarget === head && ui.handOn(e, body))) return; e.preventDefault(); const on = e.currentTarget, off = on === ruler || on === rows ? 0 : e.clientX - grab.getBoundingClientRect().left - grab.offsetWidth / 2; quiet(); scrub = { on, off, t: 0 }; on.setPointerCapture(e.pointerId); el.classList.add('pulling'); slide(e);
    }
    function slide(e) { if (!scrub) return; const t = (scrub.t = secondAt(e, scrub.off)); stand(t); tip.hidden = false; tip.innerHTML = `<b>${Math.abs(t) < 0.005 ? 'On the hit' : `${t < 0 ? '−' : '+'}${Math.abs(t).toFixed(2)} s`}</b>`; tip.style.left = clamp(leftOf() + X(t) - tip.offsetWidth / 2, 0, body.clientWidth - tip.offsetWidth) + 'px'; tip.style.top = body.parentNode.scrollTop + 24 + 'px'; }
    function drop(e) { if (!scrub) return; const t = scrub.t; scrub = null; tip.hidden = true; el.classList.remove('pulling'); if (e.type === 'pointercancel') { frame(); return; } setPin(t); frame(); play(); }
    for (const x of [ruler, head, grab]) { x.addEventListener('pointerdown', take); x.addEventListener('pointermove', slide); x.addEventListener('pointerup', drop); x.addEventListener('pointercancel', drop); x.addEventListener('dblclick', () => { quiet(); setPin(null); frame(); }); }
    // the empty part of a row does the same. A finger may also want to scroll there, so it has to go sideways first, or let go again
    let still = null; const onLane = (e) => e.target.closest('.stk-l') && !e.target.closest('.fc');
    rows.addEventListener('pointerdown', (e) => { if (e.button || !onLane(e)) return; if (e.pointerType === 'mouse') take(e); else still = [e.clientX, e.clientY]; });
    rows.addEventListener('pointermove', (e) => { if (still && Math.abs(e.clientX - still[0]) > 6) { still = null; take(e); } slide(e); });
    rows.addEventListener('pointerup', (e) => { if (still) { still = null; take(e); } drop(e); }); rows.addEventListener('pointercancel', (e) => { still = null; drop(e); });
    rows.addEventListener('dblclick', (e) => { if (onLane(e)) { quiet(); setPin(null); frame(); } });
    grab.addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey) return; const t = pin() == null ? first() : pin(), d = (e.shiftKey ? 0.01 : 0.1), to = { ArrowLeft: t - d, ArrowRight: t + d, Home: null, End: 0 }[e.key]; if (to === undefined) return; e.preventDefault(); e.stopPropagation(); quiet(); setPin(to); frame(); });
    /** What can be done with one effect of the stack. at: a button or a place. */
    function rowMenu(b, i) {
      const c = clips()[i]; if (!c) return; const loops = KINDS[c.k].loop, n = KINDS[c.k].name;
      ui.menu(b, [{ label: 'Duplicate', hint: 'Ctrl D', icon: 'copy', act: () => twice(i) }, { label: 'New version', hint: 'The same effect, made differently', icon: 'dice', act: () => another(i) }, { label: solo === i ? 'Hear all of them' : 'Hear only this one', icon: 'solo', act: () => { solo = solo === i ? -1 : i; marks(); play(); } }, !loops && Math.abs(c.t) > 0.004 && { label: 'Put it on the hit', hint: `Now ${where(c.t)}`, icon: 'flag', act: () => { edit((s) => { s.clips[i].t = 0; }); play(); } }, (c.a || c.z) && { label: 'Bring back all of it', hint: 'It is cropped now', icon: 'undo', act: () => uncrop(i) }, i > 0 && { label: 'Move up', hint: 'Alt ↑, or drag it', icon: 'up', act: () => { move(i, i - 1); reach(i - 1, 'data-d'); } }, i < clips().length - 1 && { label: 'Move down', hint: 'Alt ↓, or drag it', icon: 'down', act: () => { move(i, i + 1); reach(i + 1, 'data-d'); } }, { label: 'Remove', icon: 'trash', act: () => remove(i) }].filter(Boolean), { label: n, end: true });
    }
    rows.addEventListener('contextmenu', (e) => { const r = e.target.closest('[data-i]'); if (!r) return; e.preventDefault(); rowMenu($('[data-d]', r), +r.dataset.i); });

    // ---------------------------------------------------------------- using it
    function save() {
      const s = S(); if (!s.clips.length) return; const l = St().stacks, i = l.findIndex((x) => x.id === s.id);
      if (i >= 0 && gist(clean(l[i])) === gist(s) && l[i].name === s.name) { const was = l.splice(i, 1)[0]; o.keep(); marks(); o.onSaved(); ui.toast('Removed from your saved stacks', { act: { label: 'Undo', fn: () => { l.splice(i, 0, was); o.keep(); marks(); o.onSaved(); } } }); return; }
      if (!s.id) s.id = Date.now().toString(36); const x = Object.assign(copy(), { look: '', sec: 0 }); if (i >= 0) l[i] = x; else l.unshift(x); if (l.length > 100) l.pop();
      o.keep(); marks(); o.onSaved(); ui.toast(i >= 0 ? 'Saved over the one you had' : 'Saved. It’s under Saved, at the top of this page');
      make(true).then((r) => { if (!r) return; Object.assign(x, { look: sketch(r.mix), sec: cent(r.mix.sec) }); o.keep(); o.onSaved(); }).catch(() => {}); // its picture, once it is made
    }
    /** The picture of a sound, small enough to keep: like those in fx-looks.js. */
    const sketch = (m) => [...m.look].map((d) => { const n = 48, w = d.length / n; return Array.from({ length: n }, (_, j) => B36[Math.round(Math.min(1, Math.sqrt(Math.max(...d.slice(Math.floor(j * w), Math.max(Math.floor(j * w) + 1, Math.floor((j + 1) * w)))))) * 35)]).join(''); }).join(' ');
    function toSong() { const song = o.songNow(), l = clips().filter((c) => !c.off); if (!song || !l.length) return; quiet(); MG.studio.addStack(song, l.map(({ k, s, n, p, g, t, a, z }) => ({ k, s, n, p, g, t, a, z }))); }
    const fileName = () => M.safeName(nameOf(S()));
    async function whole(studio) { const x = await make(true); return { name: `${fileName()}${studio ? ' 24-bit 48k' : ''}.wav`, blob: await (studio ? MG.encodeStudioWav(x.mix.buf) : MG.encodeWav(x.mix.buf)), lead: x.mix.lead }; }
    async function each(studio) { const x = await make(true), names = new Set(), out = []; for (const s of stemsOf(x.runs)) { let n = `${fileName()} - ${s.name}`, i = 2; while (names.has(n)) n = `${fileName()} - ${s.name} ${i++}`; names.add(n); out.push({ name: n + '.wav', blob: await (studio ? MG.encodeStudioWav(s.x.buf) : MG.encodeWav(s.x.buf)), lead: s.lead }); } return out; }
    async function download(what, share) {
      const m = ui.toast('Making your stack', { stay: true });
      try { const f = what === 'each' ? await each(true) : [await whole(what === 'studio')]; if (share) { m.off(); await ui.share(f, nameOf(S())); } else m.done(`Saved to ${await M.saveFiles(f)}`); } catch (e) { if (e.name === 'AbortError') m.off(); else { console.error(e); m.done('That didn’t work. Check your connection and try again.'); } }
    }
    /** For another program: the finished file and where in it the hit is, or one file for each effect. */
    const forHost = (apart) => { quiet(); return { name: nameOf(S()), make: async () => { if (apart) { const l = await each(true); return { files: l, lead: l[0].lead }; } const f = await whole(true); return { file: f, lead: f.lead }; } }; };
    const some = () => clips().some((c) => !c.off) || (ui.toast(clips().length ? 'Every effect in the stack is off. Turn one on first.' : 'The stack is empty. Add an effect first.'), false);
    function fresh() { if (!clips().length) return; edit((s) => { for (const c of s.clips) c.s = 1 + Math.floor(Math.random() * 46654); }); play(); }
    const act = {
      play: press, loop: () => o.setLoop(!o.loop), browse: () => { browse = !browse; draw(); }, undo, new: fresh, heart: save, song: toSong, open: () => open(!St().stackOpen), put: () => { if (some()) MG.host.putEffect(forHost()); },
      files: (b) => { if (some()) ui.menu(b, [...(MG.host ? [...MG.host.effectActions(forHost, clips().filter((c) => !c.off).length > 1), 'Save as a file'] : []), { label: 'WAV', hint: 'All of it as one sound', icon: 'download', act: () => download('wav') }, { label: 'Studio WAV', hint: '24-bit, 48 kHz', icon: 'video', act: () => download('studio') }, clips().filter((c) => !c.off).length > 1 && { label: 'Each effect as its own file', hint: 'They all start together', icon: 'folder', act: () => download('each') }, ui.canShare && { label: 'Share…', hint: 'Send it to another app', icon: 'share', act: () => download('wav', true) }], { label: MG.host ? 'Add to timeline' : 'Download', end: true }); },
      more: (b) => { const n = clips().length, song = o.songNow(), small = el.clientWidth < 620; ui.menu(b, [small && n > 0 && { label: 'New version of all of them', hint: 'The same effects, made differently', icon: 'dice', act: fresh }, small && past.length > 0 && { label: 'Undo', icon: 'undo', act: undo }, small && n > 0 && song && { label: `Add to ${song.name}`, hint: 'In Create', icon: 'plus', act: toSong }, next.length > 0 && { label: 'Redo', hint: 'Ctrl Shift Z', icon: 'take', act: redo }, { label: S().tune ? 'Tuned together' : 'Each in its own pitch', hint: S().tune ? 'Their basses share one note. Press to leave each as it was' : 'Press to give their basses one note', icon: S().tune ? 'check' : 'link', act: () => { edit((s) => { s.tune = !s.tune; }); play(); } }, n > 0 && { label: 'Ready-made stacks', hint: 'Yours can be brought back with Undo', icon: 'collection', act: () => { quiet(); St().stackOpen = true; browse = true; draw(); } }, n > 0 && { label: 'Start a new stack', hint: 'This one goes, unless you saved it', icon: 'trash', act: clear }].filter(Boolean), { label: 'Stack', end: true }); },
    };
    function clear() { if (!clips().length) return; quiet(); sel = solo = -1; St().stackAt = null; edit(() => { St().stack = empty(); }); ui.toast('A new, empty stack', { act: { label: 'Undo', fn: undo } }); }
    el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.start != null) load(START[+b.dataset.start]); else if (act[b.dataset.s]) act[b.dataset.s](b); });
    name.addEventListener('input', () => { S().name = name.value.trimStart().slice(0, 40); o.keep(); marks(); }); name.addEventListener('keydown', (e) => { if (e.key === 'Enter') name.blur(); e.stopPropagation(); }); name.addEventListener('blur', () => { S().name = S().name.trim(); draw(); });
    new ResizeObserver(() => { if (!drag && St().stackOpen && body.clientWidth) place(); }).observe(body);
    desk.on(state); ui.painters.add(frame); now.on('track', marks);
    return {
      el, add, change, choose, remove, twice, move, undo, redo, play, press, quiet, draw, marks, load, open, clear, spec, again, save, where,
      get sel() { return sel; }, get clip() { return clips()[sel] || null; }, get run() { return runs[sel] || null; }, get size() { return clips().length; }, get past() { return past.length; }, get sounding() { return !!mine(); }, get alone() { return alone; }, set alone(v) { alone = v; },
    };
  }
  MG.fxStack = { grips, twoPresses, stretchy, peel, area, clean, empty, nameOf, gist, runsOf, mixOf, stemsOf, START };
})();
