/* The Effects tab of a song: every sound effect as a clip that can be dragged to where it should land. A clip is held at its key
   moment (the peak of a whoosh, the end of a riser), and that moment snaps to sections, beats, the big moment and, inside a video editor, its cuts. */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, now = MG.now, player = now.player, desk = MG.desk, F = MG.fxSong, K = MG.fxStack, E = MG.effects, ui = MG.ui, { esc, $, $$ } = ui, { icon } = MG, { clamp } = M, { KINDS } = MG.fx;

  /** c: the timeline it belongs to. {side, main, X(seconds), get song, track, secs, width, mix, cuts (seconds where the picture changes, if known), peakTime(), snap(seconds, seconds per pixel), onFx(list, label), onFxNew(list, label)} */
  function panel(c) {
    let list = [], runs = [], news = new Set(), lit = 0, sel = -1, drag = null, shown = '', mode = '', held = false, high = 55, rows = 6; // how high a layer is, and how many are shown
    c.main.innerHTML = `<div class="fx-map"><div class="fcs" role="group" aria-label="Sound effects on the song"></div><i class="fc-to" hidden></i><p class="fc-none">${M.TOUCH ? 'No effects yet' : 'Double-click where you want one, or press “Add an effect”.'}</p><output class="en-tip" hidden></output></div>`;
    const map = $('.fx-map', c.main), row = $('.fcs', c.main), tip = $('.en-tip', c.main), none = $('.fc-none', c.main), goal = $('.fc-to', c.main);
    const send = (l, label, pick) => { const x = pick != null ? l[pick] : null; list = F.clean(l); const at = x ? list.findIndex((y) => y.k === x.k && y.s === x.s && Math.abs(y.t - x.t) < 0.02 && (x.l == null || y.l === x.l)) : -1; sel = x ? at : pick === undefined ? sel : -1; if (F.laid(list)) { const on = F.layers(F.clips(list, c.song), at); list = list.map((y, i) => Object.assign({}, y, { l: on[i] })); } c.onFx(list, label); }; // once they were arranged by hand, none changes its layer by itself
    const change = (x, label) => { const l = list.slice(); l[sel] = Object.assign({}, l[sel], x); send(l, label || 'Effect changed', sel); };
    const time = (t) => M.fmtTenths(t), nameOf = (x) => `${x.k}/${x.s}/${x.t}`;

    // ---------------------------------------------------------------- the clips
    function show() {
      if (drag || !c.song) return;
      list = c.mix.fx; if (sel >= list.length) sel = -1;
      runs = F.clips(list, c.song);
      const had = row.contains(document.activeElement) ? +document.activeElement.dataset.i : -1, secs = c.secs;
      // a clip goes to the first lane that is free there
      const w = (o) => Math.max(16, c.X(o.sec) - 2), left = (o) => clamp(c.X(Math.max(0, o.at)), 0, c.width - 16), long = (o) => KINDS[o.c.k].name.length * 6.6 + 18; let ends;
      /** Finds a lane for every clip. names: keep room for the whole name, also where the clip is shorter than that. */
      const place = (names) => {
        ends = []; const last = [];
        runs.forEach((o) => {
          const a = left(o), b = Math.min(c.width, a + w(o)), wide = names ? Math.max(b - a, long(o)) : b - a, from = Math.min(a, c.width - wide); let j = ends.findIndex((x) => x <= Math.max(0, from) - 2); if (j < 0) j = ends.length;
          if (last[j]) last[j].room = Math.min(last[j].room, a - last[j].l - 4);
          ends[j] = Math.max(b, from + wide); last[j] = Object.assign(o, { lane: j, l: a, w: b - a, room: c.width - a, back: Math.min(0, from - a) });
        });
        return ends.length;
      };
      map.style.removeProperty('--tall'); const space = map.clientHeight;
      if (F.laid(list)) { // arranged by hand
        const on = F.layers(runs), rowsOf = []; runs.forEach((o, i) => { Object.assign(o, { lane: on[i], l: left(o) }); o.w = Math.min(c.width, o.l + w(o)) - o.l; (rowsOf[o.lane] = rowsOf[o.lane] || []).push(o); });
        for (const q of rowsOf) if (q) { let end = 0; q.sort((a, b) => a.l - b.l).forEach((o, i) => { const next = q[i + 1]; o.room = next ? next.l - o.l - 2 : c.width - o.l; o.back = next ? 0 : -clamp(long(o) - o.room, 0, Math.max(0, o.l - end - 4)); o.name = o.room - o.back; end = Math.max(end, o.l + o.w); }); }
      } else { if (place(true) > (space > 260 ? 6 : 4)) place(false); for (const o of runs) o.name = Math.max(o.w, o.room - o.back); }
      size(clamp(Math.max(0, ...runs.map((o) => o.lane + 1)) + 1, 6, F.LAYERS), space); const h = high;
      map.style.setProperty('--lines', secs.slice(1).map((s) => `linear-gradient(var(--line), var(--line)) ${c.X(s.start).toFixed(1)}px 0 / 1px 100% no-repeat`).concat(c.cuts.slice(0, 300).map((t) => `linear-gradient(#ffb566, #ffb566) ${c.X(t).toFixed(1)}px 100% / 1px 10px no-repeat`)).join(', ') || 'none');
      const since = performance.now() - lit, glow = since < 1600; // the ones just added light up
      row.innerHTML = runs.map((o, i) => {
        const k = KINDS[o.c.k], key = c.X(o.c.t) - o.l;
        return `<button class="fc${o.loop ? ' loop' : ''}${i === sel ? ' on' : ''}${o.w < 30 ? ' tiny' : ''}${glow && news.has(nameOf(o.c)) ? ' fresh' : ''}${MG.own && MG.own.lost.has(o.c.k) ? ' lost' : ''}" data-i="${i}" tabindex="${i === Math.max(0, sel) ? 0 : -1}" style="left:${o.l.toFixed(1)}px;width:${o.w.toFixed(1)}px;top:${o.lane * h + 2}px;height:${h - 4}px;--g:${(0.4 + o.c.g / 200).toFixed(2)}${glow ? `;animation-delay:-${Math.round(since)}ms` : ''}" aria-pressed="${i === sel}" aria-label="${esc(k.name)}, lands at ${time(o.c.t)}, layer ${o.lane + 1}" title="${esc(k.name)}, lands at ${time(o.c.t)}">${o.room > 34 || o.back ? `<b style="max-width:${Math.floor(o.name - 9)}px;margin-left:${o.back.toFixed(0)}px">${esc(k.name)}</b>` : ''}<span>${E.wave(o.c.k, o.x, clamp(Math.round(o.w), 12, 480), F.heard(o.c, o.x))}</span>${key > 3 && key < o.w + 3 ? `<i style="left:${key.toFixed(1)}px"></i>` : ''}${K.grips(o.c)}</button>`;
      }).join('');
      none.hidden = !!list.length; tip.hidden = goal.hidden = true;
      if (had >= 0) { const b = $(`[data-i="${sel >= 0 ? sel : Math.min(had, runs.length - 1)}"]`, row); if (b) b.focus({ preventScroll: true }); }
      paintSide();
    }

    /** So many layers, in this much space. They are never flatter than a finger: rather the page grows. */
    function size(n, space) { rows = n; if (space) high = Math.max(44, Math.floor(space / n)); map.style.setProperty('--lane', high + 'px'); map.style.setProperty('--tall', high * n + 'px'); }

    // ---------------------------------------------------------------- the side: what to do, or the chosen effect
    function paintSide() {
      const x = list[sel], is = x ? 'one/' + x.k : 'all';
      if (is !== shown || !c.side.firstChild) {
        shown = is;
        c.side.classList.toggle('one', !!x);
        c.side.innerHTML = x ? `<div class="fxs-l"><div class="en-h"><h2>${esc(KINDS[x.k].name)}</h2><button class="ib" data-f="done" aria-label="Done" title="Done (Esc)">${icon('close')}</button></div>
            <div class="fxs-r"><button class="ib" data-f="hear" aria-label="Play it on its own" title="Play it on its own">${icon('play')}</button><button class="ib" data-f="new" aria-label="${KINDS[x.k].own ? 'Another one of your sounds' : 'New version'}" title="${KINDS[x.k].own ? 'Another one of your sounds' : 'New version'} (V)">${icon('dice')}</button><button class="ib" data-f="swap" aria-label="Another effect" title="Another effect instead">${icon('turn')}</button><button class="ib" data-w="back" aria-label="Reverse" aria-pressed="false" title="Play it backwards">${icon('back')}</button><button class="ib" data-f="copy" aria-label="Put it on the song once more" title="Put it on the song once more">${icon('plus')}</button><button class="ib" data-f="out" aria-label="Remove" title="Remove (Delete)">${icon('trash')}</button></div>
            <p class="fxs-t"></p><div class="ctl" data-lv><div class="ctl-h"><label for="fxlv">This effect’s volume</label><span class="v"></span></div><input type="range" id="fxlv" min="0" max="${F.TOP}" step="5" title="How loud it is on the song. Double-click for 100%"></div><div class="fxs-y"><span>Layer</span><button class="ib" data-f="up" aria-label="One layer up" title="One layer up (Alt ↑)">${icon('up')}</button><b></b><button class="ib" data-f="down" aria-label="One layer down" title="One layer down (Alt ↓)">${icon('down')}</button></div></div>
            <div class="fxs">${E.dials(x, KINDS[x.k].loop ? ['n'] : [], true)}</div>`
          : `<div class="en-h"><h2>Effects</h2></div><p class="fxs-0">Hits, risers and whooshes on top of your song, in its key.</p><div class="fxs-b"><button class="btn main" data-f="add">${icon('plus')}Add an effect</button><button class="btn some half" data-f="fresh" title="Every effect is replaced by a new one, in the same place">${icon('dice')}Shuffle</button><button class="btn some half" data-f="more" title="Keeps these and adds more of them">${icon('plus')}More</button><button class="btn some" data-f="only" title="Without the music. Long silences are left out"></button><button class="btn" data-f="auto" aria-haspopup="menu">${icon('dice')}Add them for me</button><button class="btn some" data-f="version" aria-haspopup="menu" title="The song as it is now stays under Versions">${icon('collection')}New version</button><button class="btn quiet some" data-f="none">${icon('trash')}Take them all out</button></div>
            <div class="ctl some fxs-v"><div class="ctl-h"><label for="fxall">All effects’ volume</label><span class="v"></span></div><input type="range" id="fxall" min="0" max="${F.TOP}" step="5" title="How loud all of them are together. Double-click for 100%"></div>`;
      }
      if (!x) {
        c.side.dataset.n = list.length ? 'some' : ''; $('.en-h h2', c.side).textContent = list.length ? `${list.length} ${list.length === 1 ? 'effect' : 'effects'}` : 'Effects'; paintOnly();
        const r = $('#fxall', c.side), v = c.mix.fxv; if (!r.matches(':active')) r.value = v; r.style.setProperty('--p', (r.value / F.TOP) * 100 + '%'); $('.fxs-v .v', c.side).textContent = r.value + '%'; return;
      }
      const r = $('#fxlv', c.side); if (!r.matches(':active')) r.value = x.g; r.style.setProperty('--p', (r.value / F.TOP) * 100 + '%'); $('[data-lv] .v', c.side).textContent = r.value + '%';
      const s = c.secs.find((q) => x.t >= q.start - 0.06 && x.t < q.end - 0.06), first = s && Math.abs(x.t - s.start) < 0.06;
      $('.fxs-t', c.side).innerHTML = `Lands at <b>${time(x.t)}</b>${s ? (first ? ', where the ' : ', in the ') + esc(s.name.toLowerCase()) + (first ? ' starts' : '') : ''}${x.a || x.z ? ' · cropped <button data-f="uncrop">Bring it all back</button>' : ''}${MG.own && MG.own.lost.has(x.k) ? ' · its file can’t be found, so it’s silent' : ''}`;
      const y = runs[sel] ? runs[sel].lane : 0; $('.fxs-y b', c.side).textContent = y + 1; $('[data-f=up]', c.side).disabled = y < 1; $('[data-f=down]', c.side).disabled = y >= F.LAYERS - 1;
      const o = runs[sel], made = o && o.c === x ? (o.x && (o.x.whole || o.x)) || null : undefined, w = $('.fxl-w', c.side); if (w && made !== undefined) w.innerHTML = E.wave(x.k, made, 200);
      E.paintDials(c.side, x, made);
    }
    /** The button that plays them without the music. */
    function paintOnly() { const b = $('[data-f=only]', c.side); if (!b) return; const on = player.only && player.playing && now.is(c.track.id); b.innerHTML = on ? `${player.waiting ? '<span class="spin"></span>' : icon('pause')}Pause` : `${icon('play')}Play effects only`; b.setAttribute('aria-pressed', on); }
    now.on('state', () => { if (c.song && c.side.firstChild) paintOnly(); });
    const choose = (i) => { if (i === sel) return; sel = i; $$('.fc', row).forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-pressed', j === i); b.tabIndex = j === Math.max(0, i) ? 0 : -1; }); paintSide(); };
    /** Plays one effect by itself; while the song plays, it is heard there. */
    function hear(i, always, asMade, part = '') {
      const o = runs[i]; if (!o || (player.playing && !always)) return;
      player.unlock(); const spec = F.specOf(asMade ? Object.assign({}, list[i], { p: {} }) : list[i], c.song); hear.last = spec; E.paintLone(c.side, part);
      if (player.playing) player.pause();
      desk.get(spec).then((x) => (x && part ? desk.get(Object.assign({}, spec, { only: part, gain: x.gain })) : x)).then((x) => { if (x && hear.last === spec) { desk.play(asMade || !list[i] ? x : F.cut(x, list[i]), { gain: Math.min(1, Math.pow(list[i] ? list[i].g / 100 : 1, 2)), key: 'clip' }); E.paintLone(c.side, part); } }).catch((e) => { console.error(e); ui.toast('That effect could not be made. Check your connection and try again.'); });
    }

    // ---------------------------------------------------------------- where a new one goes
    /** The nearest beat of the song. */
    function beat(t) { const s = c.secs.reduce((a, b) => (b.start <= t + 0.06 ? b : a)), n = Math.round((t - s.start) / c.song.beatSec); return Math.min(c.song.duration - 0.1, s.start + n * c.song.beatSec); }
    /** Where the listener is, or else the big moment. */
    function spot() { const p = now.is(c.track.id) ? player.position() : 0, peak = c.peakTime(); return p > 0.4 && p < c.song.duration - 0.4 ? beat(p) : peak != null ? peak : 0; }
    /** Puts an effect on the song and chooses it. */
    function put(x, t = spot()) {
      if (c.mix.fx.length >= F.MOST) { ui.toast(`A song can have up to ${F.MOST} effects`); return; }
      const kind = KINDS[x.k]; if (kind.loop && !x.n) x = Object.assign({}, x, { n: clamp(kind.sec[1], 1, c.song.duration - t) });
      if (F.rises(x.k) && !x.n && t > 1) { const bar = c.song.barSec, n = [4, 2, 1].find((b) => b * bar <= Math.min(t, kind.sec[2], 8.5)); if (n) x = Object.assign({}, x, { n: n * bar }); } // whole bars, so that it starts on a beat
      const y = Object.assign({ g: 100, p: {}, n: null }, x, { t }), l = c.mix.fx.concat(y); shown = ''; send(l, '+ ' + kind.name, l.length - 1);
    }
    /** Several at once, placed around a moment (0). Returns that moment, or null if there is no room for them. */
    function putAll(l, t = spot()) {
      if (c.mix.fx.length + l.length > F.MOST) { ui.toast(`A song can have up to ${F.MOST} effects`); return null; }
      t = clamp(t, Math.max(0, ...l.map((x) => -x.t)), c.song.duration - 0.1); send(c.mix.fx.concat(l.map((x) => Object.assign({}, x, { t: clamp(t + x.t, 0, c.song.duration - 0.05), n: KINDS[x.k].loop ? Math.min(x.n || KINDS[x.k].sec[1], c.song.duration - t - x.t) : x.n }))), `+ ${l.length} effects`, null); return t;
    }
    const pick = (t) => E.pick({ title: 'Add an effect', say: `It lands at ${time(t)}. You can drag it afterwards.`, ok: 'Add it', song: c.song, at: t, pick: (x) => put(x, t) });
    /** Sounds from the user's own folder to choose from, if there is one and they want them used (only in the extension for DaVinci Resolve). */
    const own = (seed) => (MG.own ? MG.own.mine(seed) : null);
    /** Asks which effects should be added. */
    function autoMenu(b) {
      const w = MG.own ? MG.own.use : '', set = (id, label, hint) => ({ label, hint, on: w === id, act: () => { MG.own.use = id; autoMenu(b); } });
      ui.menu(b, [{ label: 'At the big moments', hint: 'Risers and hits', icon: 'flag', act: () => auto(false) }, { label: 'At every change', hint: 'Also from part to part', icon: 'effects', act: () => auto(true) }, { label: 'At every change, with drum builds', hint: 'Drums lead in, a boom ends it', icon: 'drum', act: () => auto(true, true) },
        ...(!MG.own ? [] : w ? [null, 'Choose from', set('both', 'Both', 'Yours are blue, BGM Studio’s orange'), set('mine', 'My sounds only', 'Drum builds are always BGM Studio’s'), set('ours', 'BGM Studio’s only')] : [null, { label: 'Use my own sounds too…', hint: 'Whooshes, risers and booms from a folder', icon: 'folder', act: () => ui.go('effects?f=own') }])], { label: 'Add them for me' });
    }
    /** all: at every change, and not only at the big moments. drums: only drum builds, each with its boom. */
    function auto(all, drums) {
      const seed = 1 + Math.floor(Math.random() * 99999), one = drums ? F.drums(c.song, { seed, mine: own(seed) }) : F.suggest(c.song, { all, seed, mine: own(seed) }), l = one.length || drums ? one : F.suggest(c.song, { all: true, seed, mine: own(seed) }), had = list.length;
      if (!l.length) { ui.toast(drums ? 'This song has no change that a drum build could lead into. Add one yourself where you want it.' : 'This song has no moments that call for an effect. Add one yourself where you want it.'); return; }
      sel = -1; send(l, 'Effects added', null); ui.toast(`${l.length} ${l.length === 1 ? 'effect' : 'effects'} added${had ? ' in place of the ones you had' : ''}. Press play to hear them.`, { act: { label: 'Undo', fn: () => MG.studio.undo() } });
    }

    const luck = () => 1 + Math.floor(Math.random() * 99999), undo = { label: 'Undo', fn: () => MG.studio.undo() };
    /** Other effects in the place of all that are there. */
    function fresh() {
      const seed = luck(), l = F.fresh(c.song, list, { seed, mine: own(seed) }); sel = -1; send(l, 'Other effects', null); ui.toast.clear(); ui.toast(l.length === 1 ? 'A new effect in its place' : `${l.length} new effects in their place`, { act: undo });
    }
    /** More of them, beside those that are there. The new ones light up for a moment. */
    function more() {
      if (list.length >= F.MOST) { ui.toast(`A song can have up to ${F.MOST} effects`); return; }
      const seed = luck(), l = F.more(c.song, list, { seed, mine: own(seed) }); if (!l.length) { ui.toast('There is no room for more without crowding the song. You can still add one yourself.'); return; }
      sel = -1; news = new Set(l.map(nameOf)); lit = performance.now(); send(list.concat(l), `+ ${l.length} effects`, null); ui.toast.clear(); ui.toast(`${l.length} more, ${list.length} in all`, { act: undo });
    }

    /** Goes on with a new version of the song: with other effects, the same ones, or none. The one with these stays. */
    function version(what) {
      let l = []; const n = list.length;
      if (what === 'same') l = list.slice(); else if (what === 'other') { const seed = 1 + Math.floor(Math.random() * 99999), few = F.suggest(c.song, { seed, mine: own(seed) }), many = F.suggest(c.song, { all: true, seed, mine: own(seed) }); l = F.drummed(list) ? F.drums(c.song, { seed, mine: own(seed) }) : n > few.length + 2 || !few.length ? many : few; }
      if (what === 'other' && !l.length) { ui.toast('This song has no moments that call for an effect. Add one yourself where you want it.'); return; }
      sel = -1; c.onFxNew(l, what === 'none' ? 'No effects' : ''); show();
    }

    // ---------------------------------------------------------------- hands on
    c.side.addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]'); if (!b || !c.song) return; const x = list[sel];
      ({
        add: () => pick(spot()), fresh, more, only: () => c.onAlone(), auto: () => autoMenu(b),
        version: () => ui.menu(b, [{ label: 'No effects', hint: 'The music alone, to compare', icon: 'trash', act: () => version('none') }, { label: 'Other effects', hint: 'Chosen for you again', icon: 'dice', act: () => version('other') }, { label: 'The same effects', hint: 'To try changes on', icon: 'plus', act: () => version('same') }], { label: 'New version' }),
        none: () => { sel = -1; send([], 'No effects', null); ui.toast('All effects are off the song', { act: { label: 'Undo', fn: () => MG.studio.undo() } }); }, done: () => choose(-1), hear: () => hear(sel, true), new: again, uncrop: () => uncrop(sel),
        swap: () => E.pick({ title: `Instead of ${KINDS[x.k].name}`, say: 'It lands at the same moment.', ok: 'Use it', song: c.song, at: x.t, k: x.k, pick: (y) => { const kind = KINDS[y.k]; shown = ''; change(Object.assign({ a: 0, z: 0 }, y, { n: kind.loop ? x.n || kind.sec[1] : F.rises(y.k) && x.n ? clamp(x.n, kind.sec[0], kind.sec[2]) : y.n }), kind.name); } }),
        copy: () => ui.menu(b, [{ label: 'At the next part', hint: 'Where the song changes next', icon: 'next', act: onward }, { label: 'On another layer', hint: 'At the same moment, to drag from there (Ctrl D)', icon: 'copy', act: () => twice(sel) }], { label: 'Put it on the song once more' }), up: () => shift(sel, -1), down: () => shift(sel, 1), out: remove,
      }[b.dataset.f] || (() => {}))();
    });
    function onward() { const x = list[sel], s = c.secs.find((q) => q.start > x.t + 0.5); put({ k: x.k, s: x.s, n: x.n, p: x.p, g: x.g, a: x.a, z: x.z }, s ? s.start : beat(Math.min(c.song.duration - 1, x.t + c.song.barSec))); }
    /** Everything stays on the layer where it is shown now. */
    const settled = () => runs.map((o) => Object.assign({}, o, { c: Object.assign({}, o.c, { l: o.lane }) }));
    /** One layer up or down. */
    function shift(i, by) {
      const to = runs[i].lane + by; if (to < 0 || to >= F.LAYERS) return; const all = settled(); all[i].c.l = to;
      const on = F.layers(all, i, runs[i].lane); send(list.map((x, j) => Object.assign({}, x, { l: on[j] })), `${KINDS[list[i].k].name} on layer ${to + 1}`, i);
    }
    /** The same one again at the same moment, on the next layer with room. */
    function twice(i) {
      if (list.length >= F.MOST) { ui.toast(`A song can have up to ${F.MOST} effects`); return; }
      const all = settled(), y = Object.assign({}, all[i], { c: Object.assign({}, all[i].c, { l: Math.min(F.LAYERS - 1, runs[i].lane + 1) }) }), on = F.layers(all.concat(y)), n = list.length;
      send(list.concat(y.c).map((x, j) => Object.assign({}, x, { l: on[j] })), '+ ' + KINDS[y.c.k].name, n); ui.toast(`One more on layer ${on[n] + 1}. Drag it to where you want it.`);
    }
    /** Everything that was cropped off it is there again. */
    function uncrop(i) { sel = i; change({ a: 0, z: 0 }, 'All of the effect'); hear(i); }
    function again() { const x = list[sel]; if (KINDS[x.k].own) { shown = ''; change({ k: MG.own.next(x.k), a: 0, z: 0 }, 'Another sound'); } else change({ s: 1 + Math.floor(Math.random() * 46654) }, 'New version'); hear(sel); }
    function remove() { const i = sel, name = KINDS[list[i].k].name; sel = -1; send(list.filter((_, j) => j !== i), 'Without ' + name, null); }
    c.side.addEventListener('input', (e) => { if (e.target.id === 'fxlv') { list = list.slice(); list[sel] = Object.assign({}, list[sel], { g: +e.target.value }); paintSide(); } });
    c.side.addEventListener('change', (e) => { if (e.target.id === 'fxlv') { change({ g: +e.target.value }, 'Effect level'); hear(sel); } });
    c.side.addEventListener('input', (e) => { if (e.target.id === 'fxall') { const v = +e.target.value; c.edit((m) => { m.fxv = Math.abs(v - 100) < 4 ? 100 : v; }); paintSide(); } });
    c.side.addEventListener('dblclick', (e) => { if (e.target.id === 'fxall') { c.edit((m) => { m.fxv = 100; }); e.target.value = 100; paintSide(); } if (e.target.id === 'fxlv') change({ g: 100 }, 'Effect level'); });
    E.bindDials(c.side, () => list[sel], (x, done) => { if (done) { change(x); hear(sel); } else { list = list.slice(); list[sel] = Object.assign({}, list[sel], x); } }, { plain: () => hear(sel, true, true), lone: (p) => { if (c.side.lone === p) { hear.last = null; desk.stop(); E.paintLone(c.side, ''); } else hear(sel, true, false, p); }, reset: () => { change({ p: {} }, 'Back to the default'); hear(sel); } });

    desk.on(() => { if (c.side.lone && !desk.now() && hear.sounded) E.paintLone(c.side, ''); hear.sounded = !!desk.now(); });

    const X = (e) => e.clientX - map.getBoundingClientRect().left, Y = (e) => e.clientY - map.getBoundingClientRect().top, S = (px) => (px / c.width) * c.song.duration;
    /** The best moment near this one: a section, the big moment, a cut in the picture, where the video stands, or a beat. */
    function snap(t) {
      const per = S(1), peak = c.peakTime(), spots = c.secs.map((s) => s.start).concat(peak != null ? [peak] : [], c.cuts), near = spots.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a), 1e9), cut = c.snap(t, per);
      if (Math.abs(near - t) < per * 8) return near; if (cut !== t) return cut;
      const b = beat(t); return c.X(c.song.beatSec) > 5 && Math.abs(b - t) < per * 5 ? b : t;
    }
    map.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.fc'); held = !!b; if (!b || e.button) return;
      const i = +b.dataset.i, o = runs[i]; drag = { i, b, x: X(e), y: Y(e), t: o.c.t, grip: e.target.matches('u') ? e.target.className[0] : '', moved: false, clip: Object.assign({}, list[i]) }; drag.stretch = drag.grip === 'l' && e.shiftKey && K.stretchy(o.c);
      map.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); b.focus({ preventScroll: true }); choose(i);
    });
    map.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const d = X(e) - drag.x, o = runs[drag.i]; if (!drag.moved && Math.abs(d) < 3 && (drag.grip || Math.abs(Y(e) - drag.y) < 4)) return;
      drag.moved = true; drag.b.classList.add('drag');
      const free = e.altKey ? (t) => t : snap;
      if (drag.stretch) { // a riser made longer or shorter: another sound
        const [lo, hi] = F.range(o.c.k), edge = free(o.c.t - (o.c.n || o.sec) + S(d)), n = clamp(o.c.t - edge, lo, hi), a = o.c.t - n;
        drag.clip.n = Math.round(n * 10) / 10; drag.b.style.left = c.X(Math.max(0, a)) + 'px'; drag.b.style.width = Math.max(16, c.X(o.sec - (o.c.n || o.sec) + n)) + 'px'; say(E.seconds(drag.clip.n), a);
      } else if (drag.grip) { // cropped, or uncovered again; one that repeats starts or stops there
        const left = drag.grip === 'l', dur = c.song.duration, h = F.heard(o.c, o.x), at = o.c.t - (o.loop ? 0 : h.lead), end = o.loop ? o.c.t + o.sec : at + h.sec, x = F.pull(o.c, o.x, drag.grip, clamp(free((left ? Math.max(0, at) : Math.min(dur, end)) + S(d)), 0, dur)), y = Object.assign({}, o.c, x), g = F.heard(y, o.x), a = o.loop ? y.t : y.t - g.lead, b = o.loop ? y.t + y.n : a + g.sec;
        Object.assign(drag.clip, x); const l = c.X(Math.max(0, a)), r = c.X(Math.min(dur, b)) - 2; if (o.loop) { drag.b.style.left = l + 'px'; drag.b.style.width = Math.max(4, r - l) + 'px'; } else { const from = c.X(at - h.a); if (!drag.peel) drag.peel = K.peel(drag.b, E.wave(o.c.k, o.x && (o.x.whole || o.x), clamp(Math.round(c.X(h.all)), 12, 480)), from, from + c.X(h.all) - 2); drag.peel(l, Math.max(l + 2, r)); }
        say(E.seconds(o.loop ? y.n : g.sec) + (o.loop || g.sec > h.all - 0.002 ? '' : `</b><span>of ${E.seconds(h.all)}</span><b>`), left ? Math.max(0, a) : b);
      } else { drag.at = { clientX: e.clientX, clientY: e.clientY, altKey: e.altKey }; carry(); }
    });
    /** The one in hand: sideways to another moment, up or down to another layer. What lies there makes room. */
    function carry() {
      const g = drag, e = g.at, o = runs[g.i], d = X(e) - g.x, dy = Y(e) - g.y, last = c.song.duration - 0.05;
      if (!g.high && Math.abs(dy) > 12) { g.high = true; map.classList.add('sorting'); edge(); }
      if (!g.side && Math.abs(d) >= (Math.abs(dy) > 8 ? 14 : 3)) g.side = true; // a hand that goes up or down isn't perfectly straight: the moment stays
      const t = g.side ? clamp((e.altKey ? (x) => x : snap)(clamp(g.t + S(d), 0, last)), 0, last) : g.t; g.clip.t = t; g.b.style.left = o.l + c.X(t - o.c.t) + 'px';
      if (g.high || F.laid(list)) {
        const to = g.high ? clamp(Math.round(o.lane + dy / high), 0, F.LAYERS - 1) : o.lane; g.all = g.all || settled();
        if (to > rows - 2 && rows < F.LAYERS) size(Math.min(F.LAYERS, to + 2)); // there is always one more below
        const all = g.all.slice(); all[g.i] = Object.assign({}, all[g.i], { at: o.at + t - o.c.t, c: Object.assign({}, g.clip, { l: to }) }); g.on = F.layers(all, g.i, o.lane);
        $$('.fc', row).forEach((b, j) => { b.style.top = (j === g.i && g.high ? clamp(o.lane * high + dy, -8, rows * high - high + 8) : g.on[j] * high) + 2 + 'px'; });
        goal.hidden = !g.high; goal.style.top = to * high + 'px'; say(time(t) + (g.high ? `</b><span>Layer ${to + 1}</span><b>` : ''), t);
      } else say(time(t), t);
    }
    /** Held at the edge of the page, it scrolls. */
    function edge() {
      if (!drag || !drag.high) return; let q = map.parentElement; while (q && !(q.scrollHeight > q.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(q).overflowY))) q = q.parentElement;
      if (q) { const b = q.getBoundingClientRect(), up = b.top + 30 - drag.at.clientY, down = drag.at.clientY - Math.min(b.bottom, innerHeight) + 40, was = q.scrollTop; if (up > 0 || down > 0) { q.scrollTop += up > 0 ? -Math.min(5, 1 + up / 12) : rows >= F.LAYERS && map.getBoundingClientRect().bottom < b.bottom - 40 ? 0 : Math.min(3, 1 + down / 20); if (q.scrollTop !== was) carry(); } }
      requestAnimationFrame(edge);
    }
    function say(text, t) { tip.hidden = false; tip.innerHTML = `<b>${text}</b>`; tip.style.left = clamp(c.X(t) - tip.offsetWidth / 2, 0, c.width - tip.offsetWidth) + 'px'; tip.style.top = Math.max(0, drag.b.offsetTop - 32) + 'px'; }
    const ends2 = K.twoPresses((d) => list[d.i] && (list[d.i].a || list[d.i].z));
    const up = (e) => {
      if (!drag) return; const d = drag; drag = null; tip.hidden = goal.hidden = true; d.b.classList.remove('drag'); map.classList.remove('sorting');
      if (e.type === 'pointercancel') { show(); return; }
      if (!d.moved) { if (d.grip && ends2(d)) uncrop(d.i); else hear(d.i); return; }
      const l = list.slice(), name = KINDS[d.clip.k].name; l[d.i] = d.clip;
      if (d.on) { send(l.map((x, j) => Object.assign({}, x, { l: d.on[j] })), d.on[d.i] !== runs[d.i].lane ? `${name} on layer ${d.on[d.i] + 1}` : `${name} at ${time(d.clip.t)}`, d.i); show(); return; }
      send(l, d.stretch || (d.grip && KINDS[d.clip.k].loop) ? 'Effect length' : d.grip ? 'Effect cropped' : `${KINDS[d.clip.k].name} at ${time(d.clip.t)}`, d.i); show();
    };
    map.addEventListener('pointerup', up); map.addEventListener('pointercancel', up);
    c.main.closest('.tl').addEventListener('dblclick', (e) => { const at = document.elementsFromPoint(e.clientX, e.clientY); if (mode === 'on' && c.song && at.includes(map) && !at.some((x) => x.closest('.fc'))) pick(snap(clamp(S(X(e)), 0, c.song.duration - 0.1))); });
    map.addEventListener('click', (e) => { if (held) held = false; else if (!e.target.closest('.fc')) choose(-1); else if (!e.detail) { const i = +e.target.closest('.fc').dataset.i; choose(i); hear(i); } }); // (no detail: pressed with the keyboard)
    c.main.closest('.tl').addEventListener('keydown', (e) => {
      if (mode !== 'on') return; const b = e.target.closest('.fc'), i = b ? +b.dataset.i : sel;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'd' && i >= 0 && (b || c.side.contains(e.target))) { e.preventDefault(); e.stopPropagation(); sel = i; twice(i); return; }
      if (e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape' && sel >= 0) { e.preventDefault(); e.stopPropagation(); choose(-1); return; }
      if (i < 0 || e.target.matches('input') || !(b || c.side.contains(e.target))) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { sel = i; remove(); } else if (e.key.toLowerCase() === 'v') { sel = i; again(); } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) shift(i, e.key === 'ArrowDown' ? 1 : -1); else if (b && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { const j = i + (e.key === 'ArrowDown' ? 1 : -1), n = $(`[data-i="${j}"]`, row); if (n) { choose(j); n.focus({ preventScroll: true }); } } else if (b && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { // to the next beat; with Shift by a twentieth of a second
        const d = e.key === 'ArrowRight' ? 1 : -1, t = list[i].t; sel = i; change({ t: clamp(e.shiftKey ? t + d * 0.05 : beat(t + d * c.song.beatSec * (Math.abs(beat(t) - t) < 0.02 ? 1 : 0.5)), 0, c.song.duration - 0.05) }, `${KINDS[list[i].k].name} moved`); } else return;
      e.preventDefault(); e.stopPropagation();
    });
    now.on('fx', () => { if (mode === 'on' && !drag && now.is(c.track && c.track.id)) show(); }); // finished ones show how they really look
    return { show(draft) { mode = 'on'; show(draft); }, hide() { mode = ''; if (desk.now() && desk.now().key === 'clip') desk.stop(); }, put, putAll };
  }
  MG.fxPanel = panel;
})();
