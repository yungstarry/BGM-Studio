/* The page's side of the DaVinci Resolve extension. The website never loads this file. Everything here goes through MG.host,
   which the shared code asks for: songs and effects go onto the open timeline, and a song can be fitted to it. */
(function () {
  'use strict';
  const api = window.bgmResolve; if (!api) return;
  const MG = window.MG, M = MG.model, ui = MG.ui, { esc, $, $$ } = ui, { icon } = MG, FIT = 'bgm.resolve.v1';
  let S = null, off = null, about = { folder: '', name: 'Music', top: false }, fit = M.store.get(FIT, null), box = null, looking = null;

  async function call(what, arg) { const r = await api[what](arg); if (r.failed) throw Object.assign(new Error(r.failed), { code: r.code }); return r.ok; }
  const sec = (f) => f / S.timeline.fps, at = (f) => M.fmtTenths(sec(f)).replace(/\.0$/, ''), fpsText = () => String(Math.round(S.timeline.fps * 1000) / 1000);
  const said = (e) => (e.code ? e.message : 'That didn’t work. Try again, or restart DaVinci Resolve if it keeps happening.');

  // ------------------------------------------------------------------ looking at the timeline
  /** Reads the open timeline again. sure: takes a second longer, and makes certain that it is the one on screen. */
  function look(sure) {
    if (looking && (looking.sure || !sure)) return looking.job;
    const job = (looking ? looking.job.catch(() => {}) : Promise.resolve()).then(() => call('state', { sure })).then((s) => { S = s; off = null; }, (e) => { if (e.code !== 'BUSY' || !S) S = null; off = e; if (!e.code) console.error(e); }).then(() => { looking = null; paint(); if (off && !S) throw off; return S; });
    looking = { job, sure }; job.catch(() => {}); return job;
  }
  const inOut = () => { const t = S.timeline; return t.in != null || t.out != null ? [t.in || 0, t.out == null ? t.length : t.out] : null; };
  const range = (from) => (from === 'in' ? inOut() : [0, S.timeline.length]);
  /** The part the current song was fitted to, as long as the timeline still looks that way. */
  const fitted = (length) => { if (!S || !fit || fit.timeline !== S.timeline.id) return null; const r = range(fit.from); return r && r[0] === fit.a && r[1] === fit.b && (length == null || Math.abs(length - fit.duration) < 0.01) ? fit : null; };
  /** From one point of the timeline to another, in words. */
  const span = ([a, b]) => `${at(a)} to ${at(b)}`;
  /** Where a song goes if nobody says otherwise. */
  function spot(t) {
    const f = fitted(t.settings.duration); if (!f) return { at: S.timeline.head, label: 'At the playhead' };
    return { at: f.a + (f.hit != null && t.settings.hit === f.hit ? Math.round(f.nudge * S.timeline.fps) : 0), from: f.a, to: f.b, label: f.from === 'in' ? 'From in to out' : 'From start to finish' };
  }

  // ------------------------------------------------------------------ fitting a song to it
  const TOO_LONG = 'Songs can be up to 5:00. Choose a part with in and out points in DaVinci Resolve.';
  function fitTo(from, mark, hold = null) {
    const [a, b] = range(from), fps = S.timeline.fps, d = (b - a) / fps;
    if (d < M.MIN) { ui.toast('Songs are at least 0:10 long. Choose a longer part with in and out points.'); return; }
    if (d > M.MAX + 0.5) { ui.toast(TOO_LONG); return; }
    const frameRate = M.FRAME_RATES.reduce((x, y) => (Math.abs(y - fps) < Math.abs(x - fps) ? y : x)), hit = mark == null ? hold : (mark - a) / fps, had = !!MG.studio.track, r = MG.studio.fit({ duration: d, frameRate, hit });
    if (mark != null && r.hit == null) ui.toast(`The big moment can be from 0:03 to ${M.fmt(d - 4)} of the song. That marker is outside of it.`);
    fit = { timeline: S.timeline.id, from, a, b, duration: r.duration, hit: r.hit, nudge: mark == null || r.hit == null ? 0 : hit - r.hit, mark: r.hit == null ? null : mark }; // a big moment is kept in tenths of a second; the nudge makes up for the rest, to the frame
    M.store.set(FIT, fit); paint();
    if (!had) ui.toast(`The next song will be ${M.fmtTenths(r.duration).replace(/\.0$/, '')} long. Choose a style and press “Compose a new track”.`);
  }
  const COLOR = { Blue: '#4f8cff', Cyan: '#3fd0e0', Green: '#4cc36a', Yellow: '#f0cf3c', Red: '#ef5b52', Pink: '#f06fb0', Purple: '#9a6bf0', Fuchsia: '#d64fc0', Rose: '#f0a0b4', Lavender: '#b9a5ea', Sky: '#8ccdf5', Mint: '#8fe0b8', Lemon: '#efe98a', Sand: '#cbb28a', Cocoa: '#8a6a55', Cream: '#f2ead2' };
  function paint() {
    if (!box) return;
    if (!S) { box.innerHTML = `<div class="ctl-h"><span class="lab">Resolve timeline</span><button class="auto" data-rz="look">Try again</button></div><p class="hint">${looking || !off ? 'Looking for your timeline…' : esc(said(off))}</p>`; return; }
    const t = S.timeline, io = inOut(), f = fitted(MG.studio.brief.duration), pick = (from, label, a, b) => `<button data-rz="${from}" aria-pressed="${!!f && f.from === from}"${b - a < M.MIN * t.fps ? ' disabled title="Songs are at least 0:10 long"' : ''}><b>${label}</b><small>${from === 'in' ? `${at(a)} to ${at(b)}` : at(b)}</small></button>`;
    const base = f || { from: io ? 'in' : 'whole' }, [a, b] = range(base.from), marks = t.markers.filter((m) => m.at > a && m.at < b).slice(0, 24);
    box.innerHTML = `<div class="ctl-h"><span class="lab">Resolve timeline</span><button class="auto" data-rz="look" title="Read it again">Refresh</button></div>
      <p class="rz-n" title="${esc(t.name)}">${esc(t.name)}<small>${fpsText()} fps</small></p>
      <div class="rz-f">${pick('whole', 'Fit to all of it', 0, t.length)}${io ? pick('in', 'Fit in to out', io[0], io[1]) : ''}</div>
      ${marks.length ? `<p class="hint">Big moment at a marker</p><div class="rz-m">${marks.map((m) => `<button data-mark="${m.at}" aria-pressed="${!!f && f.mark === m.at}" title="${esc(m.name || 'Marker')} at ${at(m.at)}"><i style="background:${COLOR[m.color] || '#4f8cff'}"></i>${/^(marker \d+)?$/i.test(m.name) ? '' : `<span>${esc(m.name)}</span>`}${at(m.at)}</button>`).join('')}</div>` : `<p class="hint">${io ? '' : 'Set in and out points in Resolve to fit a part of it. '}Put a marker where the big moment should be, and it shows up here.</p>`}`;
  }

  // ------------------------------------------------------------------ putting things on the timeline
  const busy = new Set();
  const undo = (r) => ({ label: 'Undo', fn: () => call('remove', { timeline: r.timeline, items: r.items, tracks: r.tracks }).then(() => { ui.toast('Taken off the timeline'); look(); }, (e) => ui.toast(said(e))) });
  const bytes = async (f) => ({ name: f.name, data: await f.blob.arrayBuffer() });
  /** Writes the song again at the length of the edit (or of the part between in and out), and puts it there from the first frame to the last. */
  async function across(t, from) {
    if (busy.has(t.id + from)) return; busy.add(t.id + from);
    const m = ui.toast('Reading your timeline', { stay: true });
    try {
      await look(true); const r = range(from); if (!r) { m.done('The in and out points are gone. Set them again in DaVinci Resolve.'); return; }
      const d = (r[1] - r[0]) / S.timeline.fps; if (d < M.MIN || d > M.MAX + 0.5) { m.done(d < M.MIN ? 'Songs are at least 0:10 long.' : TOO_LONG); return; }
      m.off(); if (MG.studio.track && MG.studio.track.id === t.id) { if (!fitted(t.settings.duration) || fit.from !== from) fitTo(from, null, t.settings.hit); await putSong(MG.studio.track, { from: r[0] }); return; } // the song that is open in Create becomes a new version there
      const fps = M.fpsOf(M.FRAME_RATES.reduce((x, y) => (Math.abs(y - S.timeline.fps) < Math.abs(x - S.timeline.fps) ? y : x))), x = M.fitted(t, M.fitLength(d, fps), fps, true), was = MG.now.mixOf(t.id);
      await putSong(x, { from: r[0], mix: x === t ? was : M.moveCut(was, M.song(t.settings), M.song(x.settings)) });
    } catch (e) { if (!e.code) console.error(e); m.done(said(e)); } finally { busy.delete(t.id + from); }
  }
  /** where: 'spot', 'head' or 'start'. from: a frame instead. swap: a song that is there now. */
  async function putSong(t, { where = 'spot', from: exact = null, apart = false, swap = null, mix: own = null } = {}) {
    if (busy.has(t.id)) return;
    const mix = own ? own : MG.now.mixOf(t.id); if (!M.gains(mix).some((g) => g > 0)) { ui.toast('Every instrument is off. Turn one on first.'); return; }
    busy.add(t.id); const m = ui.toast(`Making ${t.name}`, { stay: true });
    try {
      const seen = look(true), [s, files] = await Promise.all([seen, M.filesOf(t, apart ? 'tracks' : 'studio', mix, (p) => m.set(`Making ${t.name}`, p * 0.97))]); // the playhead counts from when the button was pressed
      m.set('Putting it on your timeline', 0.98);
      const from = exact != null ? exact : swap ? swap.at : where === 'head' ? s.timeline.head : where === 'start' ? 0 : spot(t).at, saved = await call('save', { files: await Promise.all(files.map(bytes)), project: s.project });
      const r = await call('place', { timeline: s.timeline.id, swap: swap ? swap.items : [], song: { id: t.id, name: t.name, apart }, sounds: saved.files.map((f, i) => ({ file: f.file, seconds: f.seconds, at: from, track: files[i].part ? 'BGM ' + files[i].part : 'BGM' })) });
      m.off(); M.lib.downloadedNow(t);
      ui.toast(swap ? `Swapped at ${at(r.at)}` : `On your timeline at ${at(r.at)}, ${r.names.length > 1 ? `on ${r.names.length} tracks` : `track “${r.names[0]}”`}`, { act: swap ? null : undo(r) });
      look();
    } catch (e) { if (!e.code) console.error(e); m.done(said(e)); look().catch(() => {}); } finally { busy.delete(t.id); }
  }
  /** x: {name, make(): {file, lead}, or {files, lead}: several that start together, each for a track of its own; own: a sound of the user's own, which goes there as the file it is}. places: where it should land, or else on the playhead. */
  async function putEffect(x, places) {
    if (busy.has(x.name)) return; busy.add(x.name);
    const m = ui.toast(`Putting ${x.name} on your timeline`, { stay: true });
    try {
      const s0 = x.own ? await look(true) : null, p = x.own ? await MG.own.piece(x.own, s0.timeline.fps) : null; if (p) { const spots = places ? places(s0) : [s0.timeline.head], r = await call('place', { timeline: s0.timeline.id, sounds: spots.map((at) => ({ file: p.file, seconds: p.seconds, from: p.from, long: p.long, at: at - p.key, track: 'BGM Effects' })) }); m.off(); ui.toast(spots.length > 1 ? `${x.name} is at ${spots.length} markers` : `${x.name} lands at ${at(spots[0])}`, { act: undo(r) }); return; }
      const [s, made] = await Promise.all([look(true), x.make()]), spots = places ? places(s) : [s.timeline.head], early = Math.round(made.lead * s.timeline.fps), list = made.files || [made.file], saved = await call('save', { files: await Promise.all(list.map(bytes)), project: s.project });
      const r = await call('place', { timeline: s.timeline.id, sounds: spots.flatMap((p) => saved.files.map((f, i) => ({ file: f.file, seconds: f.seconds, at: p - early, track: i ? `BGM Effects ${i + 1}` : 'BGM Effects' }))) });
      m.off(); ui.toast(spots.length > 1 ? `${x.name} is at ${spots.length} markers` : `${x.name} lands at ${at(spots[0])}`, { act: undo(r) });
    } catch (e) { if (!e.code) console.error(e); m.done(said(e)); } finally { busy.delete(x.name); }
  }
  const connect = () => [{ label: 'Connect to DaVinci Resolve', hint: off ? said(off) : 'Looking for your timeline', icon: 'timeline', act: () => look(true).then((s) => ui.toast(`Connected to ${s.timeline.name}`), (e) => ui.toast(said(e))) }];

  MG.host = {
    name: 'DaVinci Resolve', ask: call, said, look, get state() { return S; }, get folder() { return about.name; },
    /** Clears up what the last recording left behind, without holding up the page. */
    sweep() { if (window.gc) window.gc({ type: 'major', execution: 'async' }); },
    async save(files) { const r = await call('save', { files: await Promise.all(files.map(bytes)) }); return r.folder.split(/[\\/]/).pop(); },
    pickFolder: (b) => ui.menu(b, [{ label: 'Open the folder', hint: about.folder, icon: 'folder', act: () => call('show').catch((e) => ui.toast(said(e))) }, { label: 'Choose another…', hint: 'Sounds already on a timeline stay where they are', icon: 'edit', act: () => call('pick').then((a) => { if (a) { about = a; M.emit('folder'); } }) }], { label: 'Your sounds' }),
    songActions(t) {
      if (!S) return connect();
      const p = spot(t), h = S.timeline.head, same = (S.placed || []).slice().sort((a, b) => (b.id === t.id) - (a.id === t.id) || Math.abs(a.at - h) - Math.abs(b.at - h)).slice(0, 3);
      const io = inOut(), fits = (r) => r && (r[1] - r[0]) / S.timeline.fps >= M.MIN, long = (r) => (r[1] - r[0]) / S.timeline.fps > M.MAX + 0.5, whole = [0, S.timeline.length], over = (from, label, r) => fits(r) && !(p.from === r[0] && p.to === r[1]) && { label, hint: long(r) ? 'Longer than 5:00. Set in and out points for a part of it' : `${span(r)}, same tune made to fit`, icon: 'fit', act: () => (long(r) ? ui.toast(TOO_LONG) : across(t, from)) };
      return [`On “${S.timeline.name}”`, { label: p.label, hint: p.from != null ? span([p.from, p.to]) : at(p.at), icon: p.from != null ? 'fit' : 'timeline', act: () => putSong(t) },
        over('whole', 'From start to finish', whole), io && over('in', 'From in to out', io),
        p.from != null && p.from !== h && { label: 'At the playhead', hint: at(h), icon: 'timeline', act: () => putSong(t, { where: 'head' }) }, p.at > 0 && p.from !== 0 && { label: 'At the start', hint: '0:00', icon: 'timeline', act: () => putSong(t, { where: 'start' }) },
        { label: 'Each instrument on its own track', hint: p.label, icon: 'create', act: () => putSong(t, { apart: true }) },
        ...same.map((x) => ({ label: `Swap with ${x.id === t.id ? 'the one' : `“${x.name}”`} at ${at(x.at)}`, hint: 'Takes its place on the timeline', icon: 'turn', act: () => putSong(t, { swap: x, apart: !!x.apart }) }))].filter(Boolean);
    },
    effectActions(get, several) {
      if (!S) return connect();
      const n = S.timeline.markers.length;
      return [`On “${S.timeline.name}”`, { label: 'At the playhead', hint: 'Its key moment lands on it', icon: 'timeline', act: () => putEffect(get()) }, n > 0 && { label: n === 1 ? 'At the marker' : `At all ${n} markers`, hint: 'Lands on each one', icon: 'flag', act: () => putEffect(get(), (s) => s.timeline.markers.map((m) => m.at)) }, several && { label: 'Each effect on its own track', hint: 'At the playhead, all lined up', icon: 'stack', act: () => putEffect(get(true)) }].filter(Boolean);
    },
    putEffect: (x) => putEffect(x),
    /** Where the picture changes, in seconds of the song in Create: known once the song has a place. */
    cuts() {
      const t = MG.studio.track; if (!S || !t) return [];
      const f = fitted(t.settings.duration), p = !f && (S.placed || []).find((x) => x.id === t.id), from = f ? f.a : p ? p.at : null; if (from == null) return [];
      return S.timeline.cuts.map((c) => sec(c - from)).filter((s) => s > 0 && s < t.settings.duration);
    },
  };

  // ------------------------------------------------------------------ the page is ready
  document.addEventListener('DOMContentLoaded', () => {
    document.body.classList.add('in-resolve');
    box = document.createElement('div'); box.className = 'ctl rz'; $('.brief-in .say-out').after(box);
    box.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.mark) { const f = fitted(MG.studio.brief.duration), m = +b.dataset.mark; fitTo(f ? f.from : inOut() ? 'in' : 'whole', f && f.mark === m ? null : m); } else if (b.dataset.rz === 'look') look(true).catch((x) => ui.toast(said(x))); else fitTo(b.dataset.rz); });
    $('.brief').addEventListener('click', () => setTimeout(paint, 0)); // another length may have been chosen there
    const pin = document.createElement('button'); $('.side-f').prepend(pin);
    const drawPin = () => { pin.innerHTML = `${icon('pin')}<em>${about.top ? 'Stays on top' : 'Keep on top'}</em>`; pin.setAttribute('aria-pressed', about.top); pin.title = 'Keeps this window in front of DaVinci Resolve'; pin.setAttribute('aria-label', 'Keep this window on top'); };
    pin.addEventListener('click', () => call('top', !about.top).then((x) => { about.top = x; drawPin(); })); drawPin();
    for (const b of $$('.bar [data-do=files]')) { b.title = 'Add to timeline'; b.setAttribute('aria-label', 'Add to timeline'); b.innerHTML = icon('timeline'); }
    $('#folder').title = 'Where your sounds are kept'; { const em = $('#folder em'); em.firstChild.textContent = 'Sounds in '; }
    call('about').then((a) => { about = a; M.emit('folder'); drawPin(); });
    paint(); look().catch(() => {}).then(() => S && look(true).catch(() => {}));
    addEventListener('focus', () => { look().catch(() => {}); }); // coming back from Resolve: something may have changed there
  });
})();
