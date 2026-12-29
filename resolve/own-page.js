/* The user's own sounds on the page (see own.js): “My sounds” on the Effects page, the folders they come from, which effects are
   chosen for a song, and putting a whole set of them on the open timeline. A sound goes there as the file it is: no copy is made. */
(function () {
  'use strict';
  const own = window.MG && window.MG.own; if (!own) return;
  const MG = window.MG, FX = MG.fx, { KINDS } = FX, M = MG.model, F = MG.fxSong, ui = MG.ui, host = MG.host, { esc, $ } = ui, { icon } = MG, { SORTS, all, lost, ask, secs } = own, KEEP = 'bgm.own.v1', FEW = 18, MANY = 120;
  let D = null, off = null, state = '', rev = 0, S = M.store.get(KEEP, {}), more = {}, heard = 0, todo = 0; // state: 'scan' while it looks through the folders, 'hear' while it listens
  S = { use: ['both', 'mine', 'ours'].includes(S && S.use) ? S.use : 'both', sort: S && SORTS[S.sort] ? S.sort : '' }; const keep = () => M.store.set(KEEP, S);
  const n = (x, one = 'sound', many = 'sounds') => `${x.toLocaleString('en-US')} ${x === 1 ? one : many}`, wrong = (e) => { if (!e.code) console.error(e); ui.toast(host.said(e)); };

  // ------------------------------------------------------------------ what there is
  const order = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }); let memo = { rev: -1, list: [] };
  /** Every sound that is here and is what it says it is, by name. The same sound in two files is there once. */
  function list() {
    if (memo.rev === rev) return memo.list; const met = new Map();
    for (const x of all.values()) if (x.here && x.f && x.f.ok && KINDS[x.id]) { const k = (x.f.q || x.f.k) + Math.round(x.f.d * 20), y = met.get(k); if (!y || (y.weak && !x.weak)) met.set(k, x); }
    memo = { rev, list: [...met.values()].sort((a, b) => order.compare(a.name, b.name)) }; return memo.list;
  }
  const words = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean), SAME = { whoosh: 'whoosh woosh swoosh swish whip transition', riser: 'riser rise buildup build uplifter tension', boom: 'boom impact hit drop bass deep', fall: 'fall downer downlifter drop', glitch: 'glitch' };
  /** Those that a search finds: every word is in the name, or says what sort it is. */
  function find(q) { const w = words(q || ''); return list().filter((x) => { const l = words(x.name), s = SAME[x.f.s].split(' '); return w.every((v) => { const u = v.length > 3 && v.endsWith('s') ? v.slice(0, -1) : v; return l.some((y) => y.startsWith(u)) || s.includes(u); }); }).map((x) => x.id); }
  /** Another one of the same sort. */
  function next(id) { const x = all.get(id), l = list().filter((y) => y.id !== id && x && x.f && y.f.s === x.f.s), good = l.filter((y) => y.f.ok === 2 && !y.weak), from = good.length > 3 ? good : l; return from.length ? from[Math.floor(Math.random() * from.length)].id : id; }

  // ------------------------------------------------------------------ the folders
  /** What the host says is there now. */
  function take(x) {
    D = x; off = null; for (const y of all.values()) y.here = false;
    for (const [id, name, sorts, weak, f] of x.sounds) { const y = own.enter(id, name, f || (all.get(id) || {}).f || null, true); y.sorts = sorts; y.weak = !!weak; }
    const back = [...lost].filter((id) => all.has(id) && all.get(id).here); for (const id of back) own.forget(id); if (back.length) again(); rev++;
  }
  /** Songs and stacks get back what was missing in them. */
  const again = () => { MG.now.effects(); MG.effects.redraw(); };
  let job = null;
  /** Looks through the folders, also for one that was moved, and listens to what is new. */
  function look() {
    return job || (job = (async () => {
      state = 'scan'; draw();
      try { if (!D) { take(await ask('own')); draw(); } if (D.folders.length) { const x = await ask('ownScan'); take(x); told(x); } } catch (e) { off = e; if (!e.code) console.error(e); } finally { job = null; state = ''; draw(); }
      listen();
    })());
  }
  const told = (x) => { for (const d of x.moved || []) ui.toast(`Found “${d.split(/[\\/]/).pop()}” in its new place. Everything that uses it goes on working.`); };
  let round = 0;
  /** Listens to every sound that hasn't been heard yet, two at a time, the surest names first. What was heard is remembered for good. */
  async function listen() {
    const me = ++round, line = [...all.values()].filter((x) => x.here && (!x.f || x.f.v !== own.V)).sort((a, b) => a.weak - b.weak); heard = 0; todo = line.length; if (!line.length) { if (state === 'hear') { state = ''; draw(); } return; }
    state = 'hear'; draw(); let i = 0, news = [], drawn = Date.now(); const send = () => { const l = news; news = []; if (l.length) ask('ownLearn', { list: l }).catch((e) => console.error(e)); };
    const go = async () => {
      while (i < line.length && me === round) {
        const x = line[i++]; let f; try { f = own.hear(await own.open(x.id), x.sorts, x.weak); } catch (e) { if (e.code) { heard++; continue; } f = { v: own.V, s: x.sorts[0], ok: 0 }; } // (it can't be opened: it isn't one for us)
        if (me !== round) return; const y = all.get(x.id); if (y && y.here) { own.enter(x.id, x.name, f, true); news.push([x.id, f]); } heard++; rev++; if (news.length >= 40) send();
        const t = Date.now(); if (t - drawn > 700) { drawn = t; if (heard < 60 || !$('.own-g')) draw(); else progress(); } await new Promise((r) => setTimeout(r, 0));
      }
    };
    await Promise.all([go(), go()]); send(); if (me !== round) return; state = ''; draw();
  }
  /** Asks the host for something about the folders, and shows what is there afterwards. */
  async function change(what, arg, say) { round++; state = 'scan'; draw(); try { const x = await ask(what, arg); if (x) { const first = !D || !D.folders.length; take(x); told(x); if (say) ui.toast(say); if (first) S.sort = ''; } } catch (e) { wrong(e); } finally { state = ''; draw(); listen(); } }
  /** What can be done with the folders. */
  function folders(b) {
    const l = D.folders, items = []; for (const f of l) { if (items.length) items.push(null); items.push(f.name, !f.gone && { label: 'Open the folder', hint: f.dir, icon: 'folder', act: () => ask('ownOpen', { dir: f.dir }).catch(wrong) }, { label: f.gone ? 'Show me where it is now…' : 'It’s somewhere else now…', hint: f.gone ? `It was in ${f.dir}` : 'Choose its new place', icon: 'edit', act: () => change('ownMove', { dir: f.dir }) }, { label: 'Don’t use it any more', hint: 'The files stay as they are', icon: 'close', act: () => change('ownDrop', { dir: f.dir }, `“${f.name}” is off the list. Nothing in it was changed.`) }); }
    ui.menu(b, [...items, null, { label: 'Add another folder…', icon: 'plus', act: () => change('ownAdd', {}) }, { label: 'Look again', hint: 'After you added or deleted sounds', icon: 'reset', act: look }], { label: 'Your sound folders', end: true });
  }

  // ------------------------------------------------------------------ the page
  const pads = (l) => l.map((x) => MG.effects.pad(MG.effects.current(x.id), 0)).join('');
  const progress = () => { const p = $('.own-p'); if (p) { $('span', p).textContent = line(); $('i', p).style.width = (todo ? (heard / todo) * 100 : 0) + '%'; } };
  const line = () => (state === 'scan' ? (D && D.folders.some((f) => f.gone) ? 'Looking for your folder…' : 'Looking through your folder…') : `Listening to each one once, to find where it lands: ${heard.toLocaleString('en-US')} of ${todo.toLocaleString('en-US')}`);
  /** “My sounds” as a page. q: only what a search finds; ours: how many of BGM Studio's effects it would find. */
  function page(q = '', ours = 0) {
    if (!D) return `<div class="none big">${off ? `<h2>That didn’t work</h2><p>${esc(host.said(off))}</p><button class="btn main" data-mine="look">Try again</button>` : '<p>Looking for your sounds…</p>'}</div>`;
    if (!D.folders.length) return state === 'scan' ? `<div class="none big"><p>${line()}</p></div>` : `<div class="none big own-0"><h2>Use your own sounds too</h2><p>Choose the folder where you keep your sound effects. Any folder works, and you can change it later. The whooshes, risers, booms, falls and glitches in it are found by their names, then each one is listened to once to find where it lands.</p><p>Your files are only read. Nothing is changed, moved or copied.</p><div>${D.hint ? `<button class="btn main" data-mine="hint" title="${esc(D.hint.dir)}">${icon('folder')}Use “${esc(D.hint.name)}”</button><button class="btn" data-mine="add">Choose another folder…</button>` : `<button class="btn main" data-mine="add">${icon('folder')}Choose a folder…</button>`}</div>${D.hint ? '<p class="hint">That’s the folder AdordevSFX uses.</p>' : ''}</div>`;
    const l = list(), by = {}; for (const s in SORTS) by[s] = []; for (const x of l) by[x.f.s].push(x); if (S.sort && !by[S.sort].length && !state) S.sort = ''; const gone = D.folders.filter((f) => f.gone), here = D.folders.filter((f) => !f.gone);
    if (q) { const l = found(q, true), rest = ours ? `<button class="btn fx-else" data-f="">${icon('search')}Show ${ours} from BGM Studio</button>` : ''; return l ? l + rest : `<div class="none big"><h2>None of your sounds is called “${esc(q)}”</h2>${state ? `<p>${line()}</p>` : '<p>Try part of its name, or what it is, like “whoosh”, “riser” or “boom”.</p>'}${rest}</div>`; }
    const head = `<div class="own-h"><div><h2>My sounds</h2><p>${n(l.length)}${here.length ? ` from ${here.map((f) => `“${esc(f.name)}”`).join(' and ')}` : ''}</p></div><button class="btn" data-mine="folders" aria-haspopup="menu">${icon('folder')}Folder</button><button class="btn main" data-mine="put" aria-haspopup="menu"${l.length ? '' : ' disabled'}>${icon('timeline')}<span>Put a set on my timeline</span></button></div>`;
    if (Date.now() - asked > 5000) setTimeout(known, 0);
    const set = SET && host.state && host.state.timeline.id === SET.timeline ? `<div class="own-t"><p><b>${n(SET.items.length)}</b> on “${esc(SET.name)}”</p><button class="btn" data-mine="swap" title="Every one is replaced by another of your sounds, in the same place">${icon('dice')}Shuffle</button><button class="btn" data-mine="extra" title="Keeps these and adds more of them">${icon('plus')}More</button><button class="btn quiet" data-mine="off">${icon('trash')}Take them off</button></div>` : '';
    const lack = state === 'scan' ? '' : gone.map((f) => `<div class="own-w"><p><b>“${esc(f.name)}” isn’t where it was.</b> It was in ${esc(f.dir)}. Songs keep the place of its sounds, and they come back as soon as it’s found.</p><button class="btn main" data-mine="move" data-dir="${esc(f.dir)}">Show me where it is…</button><button class="btn" data-mine="look">Look again</button></div>`).join('');
    const work = state ? `<div class="own-p" role="status"><span>${line()}</span><u><i style="width:${state === 'hear' && todo ? (heard / todo) * 100 : 0}%"></i></u></div>` : '';
    const tabs = !l.length ? '' : `<div class="seg own-s" role="tablist" aria-label="Which sounds">${[['', 'All', l.length], ...Object.keys(SORTS).filter((s) => by[s].length).map((s) => [s, SORTS[s][1], by[s].length])].map(([s, name, x]) => `<button role="tab" data-mine="sort" data-sort="${s}" aria-selected="${s === S.sort}">${name}<small>${x.toLocaleString('en-US')}</small></button>`).join('')}</div>`;
    const part = (s) => { const x = by[s], many = S.sort ? more[s] || MANY : FEW; return !x.length ? '' : `<section class="fx-s">${S.sort ? '' : `<div class="sec-h"><h2>${SORTS[s][1]}</h2></div>`}<div class="fx-g own-g">${pads(x.slice(0, many))}</div>${x.length > many ? `<button class="btn slim own-m" data-mine="${S.sort ? 'more' : 'sort'}" data-sort="${s}">${S.sort ? 'Show more' : `Show all ${x.length.toLocaleString('en-US')}`}</button>` : ''}</section>`; };
    const none = l.length || state || !here.length ? '' : `<div class="none"><p>${here.length > 1 ? 'Those folders have' : 'That folder has'} no sounds with whoosh, riser, boom, impact, downer or glitch in their names. Choose another one under Folder.</p></div>`;
    return `<div class="own">${head}${set}${lack}${work}${tabs}${(S.sort ? [S.sort] : Object.keys(SORTS)).map(part).join('')}${none}</div>`;
  }
  /** What a search finds among them, below ours. */
  function found(q, all1 = false) { const l = find(q), key = '?' + q, many = all1 ? more[key] || MANY : 60; if (!l.length) return ''; return `<section class="fx-s"><div class="sec-h"><h2>${n(l.length)} of yours</h2></div><div class="fx-g">${pads(l.slice(0, many).map((id) => all.get(id)))}</div>${l.length <= many ? '' : all1 ? `<button class="btn slim own-m" data-mine="more" data-sort="${esc(key)}">Show more</button>` : '<p class="hint">Only the first 60 are shown. Choose “My sounds” to search all of them.</p>'}</section>`; }
  function draw() { const at = MG.effects.at; if (at && (at.q || at.f === 'own')) { const a = document.activeElement, k = a && a.dataset && a.dataset.mine ? [a.dataset.mine, a.dataset.sort] : null; MG.effects.redraw(); if (k) { const b = [...document.querySelectorAll('.own [data-mine]')].find((x) => x.dataset.mine === k[0] && x.dataset.sort === k[1]); if (b) b.focus({ preventScroll: true }); } } const c = document.querySelector('.fx-cats [data-f=own] small'); if (c) c.textContent = list().length ? list().length.toLocaleString('en-US') : ''; }
  /** A press on the Effects page. Whether it was meant for this part of it. */
  function click(b) {
    const d = b.dataset, w = d.mine; if (!w) return false;
    ({ look, hint: () => change('ownAdd', { hint: true }), add: () => change('ownAdd', {}), folders: () => folders(b), move: () => change('ownMove', { dir: d.dir }), put: () => sets(b), swap: shuffle, extra, off: takeOff, sort: () => { S.sort = d.sort; keep(); draw(); const x = $('.own-s [aria-selected=true]'); if (x) x.focus({ preventScroll: true }); }, more: () => { more[d.sort] = (more[d.sort] || MANY) + 2 * MANY; draw(); } }[w])(); return true;
  }

  // ------------------------------------------------------------------ on the timeline
  /** The part of a file that is to be heard, in frames: {file, seconds, from, long, key: frames until it lands}. Null if Resolve can't open such a file. c: what is cropped. */
  async function piece(id, fps, c = {}) {
    const { file } = await ask('ownWhere', { id }); if (!/\.(wav|mp3|flac|m4a|aac|aiff?)$/i.test(file)) return null;
    const f = all.get(id).f, land = Math.round((f.a + f.l) * fps), end = Math.floor(f.n * fps + 1e-6), from = Math.max(0, Math.min(land, Math.floor((f.a + (c.a || 0)) * fps + 1e-6))), to = Math.max(from + 1, Math.min(end, Math.ceil((f.a + f.d - (c.z || 0)) * fps))); return { file, seconds: end / fps, from, long: to - from, key: land - from };
  }
  /** One of ours as a finished file. */
  async function made(c, song) { const x = F.cut(await MG.desk.get(F.specOf(c, song)), c), blob = await MG.encodeStudioWav(x.buf); return { name: M.safeName(`${KINDS[c.k].name} #${c.s}${song.keyName ? ' ' + song.keyName : ''}`) + ' 24-bit 48k.wav', blob, lead: x.lead, sec: x.sec }; }
  let busy = false;
  /** Puts effects on the open timeline. jobs: [{c: an effect as on a song, at: the frame it lands on, song}]. how: {song, zero} or {}, to find others for them later. swap: a set they take the place of, where each job's `old` is the one that goes; what nothing was found for stays. onto: a set they are added to. */
  async function lay(jobs, s, { how = {}, swap = null, onto = null } = {}) {
    if (busy) return; if (!jobs.length) { ui.toast(swap ? 'There is nothing else to put in their place.' : onto ? 'There is no room for more there.' : 'There is no change there that calls for a sound.'); return; } busy = true; const m = ui.toast(swap ? 'Finding other sounds' : 'Putting your sounds on the timeline', { stay: true }), fps = s.timeline.fps, timeline = s.timeline.id;
    try {
      const out = []; let i = 0, miss = 0;
      for (const j of jobs) {
        m.set(`Getting ${++i} of ${jobs.length} ready`, (i / jobs.length) * 0.9); let p = null;
        if (KINDS[j.c.k].own) { try { p = await piece(j.c.k, fps, j.c); } catch (e) { if (e.code !== 'GONE') throw e; miss++; continue; } }
        if (!p) { const x = await made(j.c, j.song), saved = await ask('save', { files: [{ name: x.name, data: await x.blob.arrayBuffer() }], project: s.project }); p = { file: saved.files[0].file, seconds: saved.files[0].seconds, from: 0, long: 0, key: Math.round(x.lead * fps) }; }
        out.push(Object.assign(p, { old: j.old, sort: KINDS[j.c.k].own ? all.get(j.c.k).f.s : '', c: { k: j.c.k, s: j.c.s, n: j.c.n || null, g: j.c.g, a: j.c.a || 0, z: j.c.z || 0 }, at: j.at - p.key, end: j.at - p.key + (p.long || Math.ceil(p.seconds * fps)) }));
      }
      if (!out.length) { m.done('Those sounds can’t be found. Has their folder been moved?'); return; } out.sort((a, b) => a.at - b.at);
      const rows = [], row = (k) => (k ? `BGM Effects ${k + 1}` : 'BGM Effects'); const gone = swap ? swap.items.filter((x) => out.some((p) => p.old === x)) : [], stay = onto ? onto.items : swap ? swap.items.filter((x) => !gone.includes(x)) : []; for (const x of stay) { let k = 0; while (row(k) !== x.track && k < 40) k++; (rows[k] = rows[k] || []).push([x.now.at, x.now.end]); }
      for (const p of out) { let k = 0; while ((rows[k] || []).some(([a, b]) => p.at < b && p.end > a)) k++; (rows[k] = rows[k] || []).push([p.at, p.end]); p.track = row(k); }
      if (swap) await ask('remove', { timeline, items: gone.map((x) => x.id), tracks: [] });
      let r; try { r = await ask('place', { timeline, sounds: out.map(({ file, seconds, at, from, long, track }) => ({ file, seconds, at, from, long, track })) }); } catch (e) { if (swap) await back(timeline, swap.how, gone, fps).catch((x) => console.error(x)); throw e; } // the old ones come back
      const items = r.items.map((id, n) => { const { c, file, seconds, from, long, key, track, sort } = out[r.put[n]]; return { id, c, file, seconds, from, long, key, track, sort }; }), had = await ask('set', { timeline }).catch(() => null);
      await ask('keepSet', { timeline, set: { how: had && !how.song ? had.how : how, items: (had ? had.items.map(bare) : []).concat(items) } });
      m.off(); ui.toast(swap ? `${n(r.items.length, 'new sound', 'new sounds')} in place of the others. The Levels page sets how loud they are.` : onto ? `${r.items.length} more, ${n(onto.items.length + r.items.length)} in all. The Levels page sets how loud they are.` : `${n(r.items.length)} on your timeline, on ${n(r.names.length, 'track', 'tracks')}. The Levels page sets how loud they are.${miss ? ` ${n(miss)} couldn’t be found.` : ''}`, { act: { label: 'Undo', fn: () => ask('remove', { timeline: r.timeline, items: r.items, tracks: r.tracks }).then(() => swap && back(timeline, swap.how, gone, fps)).then(() => { ui.toast(swap ? 'The sounds from before are back. If you had set their levels, set them once more.' : onto ? 'Taken off again' : 'Taken off the timeline'); host.look(); known(); }, wrong) } }); host.look(); known();
    } catch (e) { if (!e.code) console.error(e); m.done(host.said(e)); } finally { busy = false; }
  }
  // ------------------------------------------------------------------ the set that lies on the timeline: other sounds for it, or more
  const bare = ({ now, ...x }) => x;
  /** Puts sounds back that were taken off, where they were, also when somebody had moved or shortened them. */
  async function back(timeline, how, l, fps) {
    const whole = (x) => Math.abs(x.now.end - x.now.at - (x.long || Math.ceil(x.seconds * fps - 1e-6))) <= 1, r = await ask('place', { timeline, sounds: l.map((x) => ({ file: x.file, seconds: x.seconds, at: x.now.at, from: whole(x) ? x.from : x.now.left, long: x.now.end - x.now.at, track: x.track })) });
    const now = await ask('set', { timeline }); await ask('keepSet', { timeline, set: { how, items: (now ? now.items.map(bare) : []).concat(r.items.map((id, i) => Object.assign(bare(l[r.put[i]]), { id }))) } });
  }
  let SET = null, asked = 0;
  /** Looks which set is on the open timeline, for the line that offers to change it. */
  async function known() {
    asked = Date.now(); const s = host.state, was = SET && SET.timeline + SET.items.length; let x = null; if (s) try { x = await ask('set', { timeline: s.timeline.id }); } catch (e) { x = null; }
    SET = x && Object.assign(x, { timeline: s.timeline.id, name: s.timeline.name }); if ((SET && SET.timeline + SET.items.length) !== was) draw();
  }
  /** The set as it is this moment, and the timeline it is on. */
  async function current() { const s = await host.look(true), x = await ask('set', { timeline: s.timeline.id }); if (!x) { SET = null; draw(); ui.toast('Those sounds aren’t on this timeline any more. Press “Put a set on my timeline” for new ones.'); return null; } return { s, x }; }
  /** The frame a sound of the set lands on, wherever it was moved to. */
  const lands = (x) => { const cut = Math.abs(x.now.end - x.now.at - (x.long || x.now.end - x.now.at)) <= 1 ? x.from : x.now.left; return x.now.at + x.from + x.key - cut; };
  const songOf = (x, s) => { const t = x.how.song && M.parseCode(x.how.song), p = (s.placed || []).find((y) => y.id === x.how.song); return t ? { song: M.song(t.settings), zero: p ? p.zero : x.how.zero, p } : null; };
  /** Another sound in the place of every one of them. */
  async function shuffle() {
    let q; try { q = await current(); } catch (e) { wrong(e); return; } if (!q) return; const { s, x } = q, fps = s.timeline.fps, seed = luck(), mine = own.hand({ seed }), was = new Set(x.items.map((i) => i.c.k)), on = songOf(x, s), jobs = [], ours = [];
    const other = (k, sort, room) => { for (const [o, not] of [[{ room }, (y) => was.has(y)], [{}, (y) => was.has(y)], [{}, (y) => y === k]]) for (let i = 0; i < 80; i++) { const y = mine.of(sort, o); if (!y) break; if (!not(y.k)) return y; } return null; }; // new to the set, or if a small folder has no more of those, any other one
    for (const i of x.items) {
      const at = lands(i), { sort } = i; if (!sort) { if (KINDS[i.c.k]) ours.push({ i, at }); continue; }
      const room = sort === 'riser' ? i.key / fps : sort === 'whoosh' ? 3 : 0, y = other(i.c.k, sort, room); if (y) jobs.push({ old: i, c: Object.assign({ k: y.k, s: 1, p: {}, t: 0, g: i.c.g }, sort === 'riser' && y.lead > room + 0.02 ? { a: y.lead - room } : {}), at, song: HERE });
    }
    ours.sort((a, b) => a.at - b.at); if (on) F.fresh(on.song, ours.map(({ i, at }) => Object.assign({ p: {} }, i.c, { t: M.clamp((at - on.zero) / fps, 0, 300) })), { seed }).forEach((c, k) => jobs.push({ old: ours[k].i, c, at: ours[k].at, song: on.song }));
    else for (const { i, at } of ours) { const n = i.c.n || KINDS[i.c.k].sec[1], l = BUILDS.filter((k) => !was.has(k) && KINDS[k].sec[0] <= n && n <= KINDS[k].sec[2]); jobs.push({ old: i, c: { k: l.length ? mine.r.pick(l) : i.c.k, s: mine.r.int(1, 46655), n, p: {}, t: 0, g: 100 }, at, song: HERE }); }
    await lay(jobs, s, { how: x.how, swap: x });
  }
  /** More of them, where there is room: on the changes of the song, or beside those on the markers. */
  async function extra() {
    let q; try { q = await current(); } catch (e) { wrong(e); return; } if (!q) return; const { s, x } = q, fps = s.timeline.fps, seed = luck(), mine = own.hand({ seed }), on = songOf(x, s); mine.only = true; let jobs = [];
    if (on) jobs = F.more(on.song, x.items.filter((i) => KINDS[i.c.k]).map((i) => Object.assign({ p: {} }, i.c, { t: M.clamp((lands(i) - on.zero) / fps, 0, 300) })).sort((a, b) => a.t - b.t), { seed, mine }).map((c) => ({ c, song: on.song, at: on.zero + Math.round(c.t * fps) })).filter((j) => j.at >= (on.p ? on.p.at : 0) - 1 && j.at < Math.min(on.p ? on.p.end : Infinity, s.timeline.length + 1));
    else { let last = 0; for (const m of s.timeline.markers) { const there = x.items.filter((i) => Math.abs(lands(i) - m.at) <= 2).map((i) => i.sort || 'riser'), room = Math.min(8, (m.at - last) / fps), sort = ['boom', 'whoosh', 'riser'].find((y) => !there.includes(y) && (y !== 'riser' || room >= 1)), y = sort && jobs.length < 12 && mine.of(sort, { room: sort === 'riser' ? room : 0 }); last = m.at; if (y) jobs.push({ c: Object.assign({ k: y.k, s: 1, p: {}, t: 0, g: 100 }, sort === 'riser' && y.lead > room ? { a: y.lead - room } : {}), at: m.at, song: HERE }); } }
    await lay(jobs, s, { how: x.how, onto: x });
  }
  /** Takes the whole set off again. */
  async function takeOff() { let q; try { q = await current(); if (!q) return; const { s, x } = q; await ask('remove', { timeline: s.timeline.id, items: x.items.map((i) => i.id), tracks: [] }); ui.toast(`${n(x.items.length)} taken off the timeline`, { act: { label: 'Undo', fn: () => back(s.timeline.id, x.how, x.items, s.timeline.fps).then(() => { host.look(); known(); }, wrong) } }); host.look(); known(); } catch (e) { wrong(e); } }
  const HERE = { keyPc: null, duration: 1e6 }, luck = () => 1 + Math.floor(Math.random() * 99999);
  /** For the changes of a song that lies on the timeline. builds: with our drum builds. */
  function onSong(p, song, s, builds) {
    const seed = luck(), mine = own.hand({ seed }); mine.only = true; const l = builds ? F.drums(song, { seed, mine }) : F.suggest(song, { all: true, seed, mine });
    return l.map((c) => ({ c, song, at: p.zero + Math.round(c.t * s.timeline.fps) })).filter((j) => j.at >= p.at - 1 && j.at < Math.min(p.end, s.timeline.length + 1));
  }
  const BUILDS = 'dstomp dclimb dfest drnb dmarch dkick'.split(' ');
  const CALLED = [['build', /\b(builds?|drums?|build ?ups?)\b/i], ['riser', /\b(risers?|rise|tension)\b/i], ['boom', /\b(booms?|impacts?|hits?|drops?|bass)\b/i], ['fall', /\b(falls?|downers?|stop)\b/i], ['glitch', /\bglitch/i]];
  /** One for every marker: a whoosh, or what the name of the marker says. After a riser or a drum build comes a boom. */
  function onMarks(s) {
    const seed = luck(), mine = own.hand({ seed }), fps = s.timeline.fps, out = []; let last = 0;
    for (const m of s.timeline.markers) {
      const sort = (CALLED.find(([, x]) => x.test(m.name)) || ['whoosh'])[0], room = Math.min(8, (m.at - last) / fps), add = (x, more) => { if (x) out.push({ c: Object.assign({ k: x.k, s: 1, p: {}, t: 0, g: 100 }, more), at: m.at, song: HERE }); };
      if (sort === 'build') { const k = mine.r.pick(BUILDS), sec = KINDS[k].sec; add({ k }, { s: mine.r.int(1, 46655), n: M.clamp(room, sec[0], Math.min(8, sec[2])) }); } else if (sort === 'riser') { const x = mine.of('riser', { room: Math.max(1, room) }); add(x, x && x.lead > room ? { a: x.lead - Math.max(1, room) } : {}); }
      add(mine.of(sort === 'build' || sort === 'riser' ? 'boom' : sort)); last = m.at;
    }
    return out;
  }
  /** Asks where a set should go. */
  async function sets(b) {
    let s; try { s = await host.look(true); } catch (e) { wrong(e); return; } const items = [];
    for (const p of (s.placed || []).slice().sort((x, y) => Math.abs(x.at - s.timeline.head) - Math.abs(y.at - s.timeline.head)).slice(0, 3)) { const t = M.parseCode(p.id), song = t && M.song(t.settings); if (song) items.push(`On the changes of “${p.name}”`, { label: 'Only my sounds', hint: 'Risers, booms, whooshes and falls', icon: 'effects', act: () => lay(onSong(p, song, s, false), s, { how: { song: p.id, zero: p.zero } }) }, { label: 'With drum builds', hint: 'BGM Studio’s builds lead in, your sounds land', icon: 'drum', act: () => lay(onSong(p, song, s, true), s, { how: { song: p.id, zero: p.zero } }) }); }
    const k = s.timeline.markers.length; if (k) items.push('On your markers', { label: k === 1 ? 'At the marker' : `At all ${k} markers`, hint: 'A whoosh, or what the marker is called: riser, boom, build, fall, glitch', icon: 'flag', act: () => lay(onMarks(s), s) });
    if (!items.length) { ui.toast('Put a song from BGM Studio or a marker on your timeline first. Your sounds land on its changes, or on the markers.'); return; } ui.menu(b, items, { label: 'Put a set on my timeline', end: true });
  }

  // ------------------------------------------------------------------ for the shared pages
  let quiet = 0; own.onMiss = () => { MG.now.effects && setTimeout(draw, 50); if (Date.now() - quiet < 60000) return; quiet = Date.now(); ui.toast('One of your own sounds can’t be found, so it stays silent. Has its folder been moved?', { act: { label: 'My sounds', fn: () => ui.go('effects?f=own') } }); };
  Object.assign(own, { page, found, find, next, click, piece, look, list, chip: `<button data-f="own">${icon('folder')}My sounds<small></small></button>`, mine: (seed) => { if (S.use === 'ours' || !list().length) return null; const h = own.hand({ seed }); h.only = S.use === 'mine'; return h; } });
  Object.defineProperties(own, { use: { get: () => (list().length ? S.use : ''), set: (x) => { S.use = x; keep(); } }, state: { get: () => ({ D, state, heard, todo, use: S.use }) } });
  addEventListener('load', () => setTimeout(look, 1200)); // the page itself comes first
  addEventListener('focus', () => { const at = MG.effects.at; if (at && at.f === 'own') host.look().then(known, () => {}); }); // something may have changed in Resolve
  addEventListener('focus', () => { if (D && D.folders.some((f) => f.gone) && !job && !state) look(); }); // it may have been put back, or its drive plugged in
})();
