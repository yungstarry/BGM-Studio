/* The Library: saved, downloaded and recently played tracks, and collections (one per client or project). */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, L = M.lib, now = MG.now, ui = MG.ui, { esc, $ } = ui, { icon } = MG;
  const TABS = { saved: ['Saved', L.saved], downloaded: ['Downloaded', L.downloaded], recent: ['Recent', L.recent] };
  const SORTS = { new: 'Newest first', old: 'Oldest first', name: 'Name', len: 'Shortest first', bpm: 'Slowest first', plays: 'Most played' };
  let el, list, S = { tab: 'saved', col: null, q: '', use: '', sort: 'new' }, typed = 0;

  const path = (s) => { const q = new URLSearchParams(); if (s.q) q.set('q', s.q); if (s.use) q.set('use', s.use); if (s.sort !== 'new') q.set('sort', s.sort); const t = q.toString(); return 'library/' + (s.col ? 'c/' + encodeURIComponent(s.col) : s.tab) + (t ? '?' + t : ''); };
  const set = (change, o) => ui.go(path(Object.assign({}, S, change)), Object.assign({ replace: true }, o));

  const base = () => (S.col ? L.inCollection(S.col) : TABS[S.tab][1]());
  function find() {
    let e = base();
    if (S.use) e = e.filter((x) => x.t.use === S.use);
    const q = S.q.trim().toLowerCase();
    if (q) {
      const code = M.parseCode(S.q);
      if (code) return [M.track(code.settings, { name: L.nameOf(M.codeOf(code.settings)) || M.song(code.settings).name })];
      e = e.filter((x) => [x.t.name, x.t.styleName, x.t.use, x.t.keyName, x.t.label, String(x.t.settings.seed), ...x.cols, ...x.t.genres, ...x.t.moods].some((w) => w && w.toLowerCase().includes(q)));
    }
    const by = { old: (a, b) => a.at - b.at, name: (a, b) => a.t.name.localeCompare(b.t.name), len: (a, b) => a.t.settings.duration - b.t.settings.duration, bpm: (a, b) => a.t.bpm - b.t.bpm, plays: (a, b) => b.plays - a.plays }[S.sort];
    if (S.sort === 'old') e = e.slice().reverse(); else if (by) e = e.slice().sort(by);
    return e.map((x) => x.t);
  }

  const mosaic = (name) => { const t = L.inCollection(name).slice(0, 4).map((x) => MG.cover.art(x.t.art)); return `<span class="mosaic n${t.length}">${t.join('') || `<i style="--c:${ui.tone(name)}"></i>`}</span>`; };
  function head() {
    const cols = L.collections(), all = base();
    if (S.col) {
      const s = all.reduce((a, x) => a + x.t.settings.duration, 0);
      $('.lib-h', el).innerHTML = `${mosaic(S.col)}<div><button class="back" data-go="library/saved">${icon('left')}Library</button><h1>${esc(S.col)}</h1><p>${all.length ? `${all.length} ${all.length === 1 ? 'track' : 'tracks'}, ${M.fmt(s)} of music` : 'No tracks yet'}</p></div><div class="lib-a">${all.length ? `<button class="btn main" data-playall>${icon('play')}Play all</button><button class="btn dl-all" data-dlall>${icon('download')}Download all</button>` : ''}<button class="ib" data-colmenu aria-label="Collection options">${icon('more')}</button></div>`;
    } else {
      $('.lib-h', el).innerHTML = `<div><h1>Library</h1></div><div class="lib-a"><button class="ib" data-libmenu aria-label="Library options" title="Back up or restore">${icon('more')}</button></div>`;
    }
    $('.lib-tabs', el).hidden = !!S.col;
    $('.lib-tabs .seg', el).innerHTML = Object.entries(TABS).map(([k, [label, get]]) => `<button role="tab" data-go="library/${k}" aria-selected="${!S.col && k === S.tab}">${label}<small>${get().length || ''}</small></button>`).join('');
    const strip = $('.lib-cols', el);
    strip.hidden = !!S.col || S.tab !== 'saved' || (!cols.length && !L.saved().length);
    strip.innerHTML = cols.map((c) => `<button data-go="library/c/${encodeURIComponent(c)}">${mosaic(c)}<b>${esc(c)}</b><small>${L.inCollection(c).length} ${L.inCollection(c).length === 1 ? 'track' : 'tracks'}</small></button>`).join('') + `<button data-do="newcol" class="add"><span class="mosaic">${icon('plus')}</span><b>New collection</b><small>For a client or project</small></button>`;
    const uses = MG.STYLE_ORDER.map((k) => MG.STYLES[k].name).filter((u) => all.some((x) => x.t.use === u));
    $('.lib-n', el).hidden = !!S.col || S.tab !== 'recent' || !all.length;
    $('.lib-tools', el).hidden = !all.length && !S.q;
    $('.lib-tools .right', el).innerHTML = `${uses.length > 1 || S.use ? `<button class="fb${S.use ? ' on' : ''}" data-use>${S.use ? esc(S.use) : 'Made for'}${icon('down')}</button>` : ''}<button class="fb" data-sort>${icon('sort')}<span>${SORTS[S.sort]}</span></button>${S.tab === 'recent' && !S.col ? `<button class="fb" data-clearall>${icon('trash')}<span>Clear</span></button>` : ''}`;
    $('.lib-tools .right', el).dataset.uses = JSON.stringify(uses);
  }
  const stamp = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-'); };
  async function backUp() {
    const fx = MG.effects.backup(); if (!L.saved().length && !L.downloaded().length && !fx.saved.length && !fx.stacks.length) { ui.toast('There is nothing to back up yet. Save a track or an effect first.'); return; }
    try { ui.toast(`Backup saved to ${await M.saveFiles([{ name: `BGM Studio library ${stamp()}.json`, blob: new Blob([L.backup()], { type: 'application/json' }) }])}`); } catch (e) { if (e.name !== 'AbortError') ui.toast('The backup could not be saved. Try again.'); }
  }
  function restore() {
    const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
    f.addEventListener('change', async () => {
      if (!f.files[0]) return; const text = await f.files[0].text(), n = L.restore(text); if (n < 0) { ui.toast('That file isn’t a BGM Studio backup.'); return; }
      const m = MG.effects.takeBack(JSON.parse(text).effects), said = [n && `${n} ${n === 1 ? 'track' : 'tracks'}`, m && `${m} ${m === 1 ? 'effect or stack' : 'effects and stacks'}`].filter(Boolean); ui.toast(said.length ? `Restored ${said.join(' and ')}` : 'Everything in that backup is already here.');
    });
    f.click();
  }
  const EMPTY = {
    saved: ['Nothing saved yet', 'Tap the heart on any track and it stays here, with its mix and every setting.'],
    downloaded: ['Nothing downloaded yet', 'Tracks you download are listed here, so you can always find the exact one you used.'],
    recent: ['Nothing played yet', 'Tracks you play or compose show up here until you close the site. Save or download the ones you want to keep.'],
  };
  function draw() {
    if (el.hidden) return;
    const found = find();
    head();
    list.show(found);
    const none = $('.none', el), [h, p] = S.q || S.use ? ['No matches', 'Try another word, or clear the search.'] : S.col ? ['This collection is empty', 'Open the menu on any track and choose “Add to collection”.'] : EMPTY[S.tab];
    none.hidden = !!found.length;
    none.innerHTML = `<h2>${h}</h2><p>${p}</p>${S.q || S.use ? '<button class="btn" data-unfilter>Clear the search</button>' : `<div class="row-btns"><button class="btn main" data-go="discover">Find music</button><button class="btn" data-go="create">Compose a track</button></div>`}`;
  }
  function show(to) {
    const q = to.query, col = to.rest[0] === 'c' ? to.rest[1] : null;
    S = { tab: TABS[to.rest[0]] ? to.rest[0] : S.tab, col, q: q.get('q') || '', use: q.get('use') || '', sort: SORTS[q.get('sort')] ? q.get('sort') : 'new' };
    const f = $('.lib-find input', el); if (document.activeElement !== f) f.value = S.q;
    draw();
  }
  function init(box) {
    el = box;
    el.innerHTML = `<div class="wrap"><div class="lib-h"></div><div class="lib-tabs"><div class="seg" role="tablist"></div></div><div class="lib-cols"></div>
      <p class="lib-n" hidden>Only tracks you save or download are kept. The others leave this list when you close the site.</p>
      <div class="lib-tools"><label class="lib-find">${icon('search')}<input type="text" autocomplete="off" spellcheck="false" placeholder="Search, or paste a track link" aria-label="Search your library, or paste a track link"></label><div class="right"></div></div>
      <ol class="rows"></ol><div class="none big" hidden></div></div>`;
    list = MG.rows.mount($('.rows', el), {
      labels: true,
      more: (t) => [
        S.col && { label: `Remove from ${S.col}`, icon: 'minus', act: () => L.toggleIn(t, S.col) },
        { label: 'Delete from this device', icon: 'trash', danger: true, act: () => { const e = L.remove(t.id); ui.toast(e && e.dl ? `${t.name} deleted. The files you downloaded are still yours.` : `${t.name} deleted`, { act: { label: 'Undo', fn: () => L.putBack(e) } }); } },
      ],
    });
    $('.lib-find input', el).addEventListener('input', (e) => { clearTimeout(typed); const v = e.target.value; typed = setTimeout(() => set({ q: v }), 160); });
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b || b.closest('.rows')) return;
      const d = b.dataset;
      if (d.go) ui.go(d.go, { top: !b.matches('.back') });
      else if ('unfilter' in d) { $('.lib-find input', el).value = ''; set({ q: '', use: '' }); } else if ('sort' in d) ui.menu(b, Object.entries(SORTS).map(([k, label]) => ({ label, on: k === S.sort, act: () => set({ sort: k }) })), { label: 'Sort', end: true });
      else if ('use' in d) ui.menu(b, [{ label: 'Everything', on: !S.use, act: () => set({ use: '' }) }, ...JSON.parse(b.parentNode.dataset.uses).map((u) => ({ label: u, on: u === S.use, act: () => set({ use: u }) }))], { label: 'Made for', end: true });
      else if ('playall' in d) { if (list.tracks.length) now.open(list.tracks[0], { queue: list.tracks }); } else if ('dlall' in d) ui.downloadAll(list.tracks); else if ('libmenu' in d) ui.menu(b, [{ label: 'Back up my library', hint: 'One small file with your saved tracks and effects', icon: 'download', act: backUp }, { label: 'Restore a backup…', hint: 'On this or another device', icon: 'reset', act: restore }].concat(document.querySelector('.side-f').offsetParent ? [] : [{ label: 'Safe for YouTube?', hint: 'What you can use this music for', icon: 'help', act: () => ui.about() }]), { label: 'Library', end: true }); else if ('clearall' in d) { if (await ui.confirm('Clear recent tracks?', 'Saved and downloaded tracks stay. The rest are forgotten.', 'Clear', true)) L.clearRecent(); } else if ('colmenu' in d) {
        ui.menu(b, [
          list.tracks.length && ui.narrow() && { label: 'Download all', hint: `${list.tracks.length} WAV ${list.tracks.length === 1 ? 'file' : 'files'}`, icon: 'download', act: () => ui.downloadAll(list.tracks) },
          { label: 'Rename…', icon: 'rename', act: async () => { const n = await ui.ask('Rename collection', { value: S.col, max: 40 }); if (n && n !== S.col) { const old = S.col; S.col = n; L.renameCollection(old, n); ui.go('library/c/' + encodeURIComponent(n), { replace: true }); } } },
          { label: 'Delete collection…', icon: 'trash', danger: true, act: async () => { if (await ui.confirm(`Delete “${S.col}”?`, 'Its tracks stay in your library.', 'Delete', true)) { const c = S.col; ui.go('library/saved', { replace: true }); L.dropCollection(c); } } },
        ], { label: S.col, end: true });
      }
    });
    M.on('library', () => { if (el.hidden) return; clearTimeout(typed); typed = setTimeout(draw, 30); });
    M.on('renamed', draw);
  }
  MG.library = { title: 'Library', init, show };
})();
