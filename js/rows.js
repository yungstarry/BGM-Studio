/* Track rows, shared by Discover and the Library: cover, name, waveform, facts and actions.
   Click a cover to play, or anywhere on a waveform to start from that spot. */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, now = MG.now, player = now.player, ui = MG.ui, { esc, $, $$ } = ui, { icon } = MG;

  /** The waveform text of a track as a drawing that stretches to any width, with a small gap wherever a new section starts. */
  function wave(wf, cuts) {
    const gap = M.gaps(cuts, wf.length);
    let d = '';
    for (let i = 0; i < wf.length; i++) { if (gap.has(i)) continue; const v = Math.max(0.6, (parseInt(wf[i], 36) / 35) * 15); d += `M${i + 0.5} ${(16 - v).toFixed(1)}v${(v * 2).toFixed(1)}`; }
    return d;
  }
  const svg = (d, cls) => `<svg class="${cls}" viewBox="0 0 80 32" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
  const facts = (t) => `${M.fmtLen(t.settings.duration, t.settings.frameRate)}`;
  function html(t, o) {
    const saved = M.lib.isSaved(t.id), tags = [...t.genres.slice(0, 1).map((x) => ['genre', x]), ...t.moods.filter((x) => x !== t.genres[0]).slice(0, 2).map((x) => ['mood', x])];
    return `<li class="row" data-id="${esc(t.id)}" style="--tint:${MG.cover.tint(t.art, '#111112')}">
      <button class="row-c" data-act="play" aria-label="Play ${esc(t.name)}">${MG.cover.art(t.art)}<span class="ov">${icon('play')}</span></button>
      <div class="row-t"><b data-act="play">${esc(t.name)}${t.fresh ? '<em>New</em>' : ''}</b><span>${esc(t.label && o.labels ? t.label + ' · ' : '')}${esc(t.styleName)}<i class="on-phone"> · ${facts(t)}</i></span></div>
      <div class="row-w" data-act="wave">${svg(wave(t.wf, t.cuts), 'w0')}${t.peak != null ? `<i class="top" style="left:${((t.peak / t.settings.duration) * 100).toFixed(1)}%" title="Big moment at ${M.fmt(t.peak)}"></i>` : ''}</div>
      <span class="row-n len">${facts(t)}</span><span class="row-n bpm">${t.bpm}<small> BPM</small></span><span class="row-n key" title="${esc(t.keyName)}">${esc(t.key + (t.minor ? 'm' : ''))}</span>
      <div class="row-g">${tags.map(([k, v]) => `<button data-act="tag" data-k="${k}" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>
      <div class="row-a"><button class="ib${saved ? ' on' : ''}" data-act="heart" aria-pressed="${saved}" aria-label="Save to library" title="${saved ? 'In your library' : 'Save to library'}">${icon(saved ? 'hearted' : 'heart')}</button><button class="ib wide" data-act="edit" aria-label="Edit in Create" title="Edit in Create: length, instruments, big moment">${icon('edit')}</button><button class="ib wide" data-act="files" aria-label="Download" title="Download">${icon('download')}</button><button class="ib" data-act="more" aria-label="More for ${esc(t.name)}" title="More">${icon('more')}</button></div></li>`;
  }

  const lists = new Set();
  /** Makes a list element show tracks. o: more(t) extra menu entries, labels, onTag(kind, value), onEdit. */
  function mount(el, o = {}) {
    let tracks = [], byId = new Map();
    const of = (e) => { const li = e.target.closest('.row'); return li && byId.get(li.dataset.id); };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'), t = of(e);
      if (!t) return;
      const act = b ? b.dataset.act : ui.narrow() ? 'play' : '';
      if (act === 'play') now.toggle(t, { queue: tracks });
      else if (act === 'wave') {
        const r = b.getBoundingClientRect(), f = M.clamp((e.clientX - r.left) / r.width, 0, 1), s = f * t.settings.duration;
        if (now.is(t.id)) { player.unlock(); player.seek(s); if (!player.playing) player.play(); } else now.open(t, { queue: tracks, at: Math.min(s, t.settings.duration - 1) });
      } else if (act === 'heart') ui.heart(t);
      else if (act === 'edit') ui.edit(t);
      else if (act === 'files') ui.menu(b, ui.files(t), { label: 'Download', end: true });
      else if (act === 'more') ui.trackMenu(b, t, { more: o.more ? o.more(t) : [], files: ui.narrow() });
      else if (act === 'tag') (o.onTag || ((k, v) => ui.go(`discover?${k}=${encodeURIComponent(v)}`, { top: true })))(b.dataset.k, b.dataset.v);
    });
    el.addEventListener('dblclick', (e) => { const t = of(e); if (t && !e.target.closest('[data-act]')) ui.edit(t); });
    let hot = 0;
    el.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-act=play], [data-act=wave]'), t = b && of(e); clearTimeout(hot); if (t && e.pointerType === 'mouse') hot = setTimeout(() => now.warm(t), 110); });
    const api = {
      el,
      /** add: only the new ones are drawn, below the rest. */
      show(list, add) {
        const from = add ? tracks.length : 0;
        tracks = list; byId = new Map(list.map((t) => [t.id, t]));
        const h = list.slice(from).map((t) => html(t, o)).join('');
        if (add) el.insertAdjacentHTML('beforeend', h); else el.innerHTML = h;
        mark();
      },
      get tracks() { return tracks; },
      hearts() { $$('.row', el).forEach((li) => { const s = M.lib.isSaved(li.dataset.id), b = $('[data-act=heart]', li); if ((b.getAttribute('aria-pressed') === 'true') !== s) { b.innerHTML = icon(s ? 'hearted' : 'heart'); b.classList.toggle('on', s); b.setAttribute('aria-pressed', s); b.title = s ? 'In your library' : 'Save to library'; } }); },
    };
    lists.add(api);
    return api;
  }

  /** Shows which row is playing. */
  function mark() {
    for (const l of lists) for (const li of l.el.children) {
      const on = now.is(li.dataset.id), was = li.classList.contains('now');
      if (!on && !was) continue;
      li.classList.toggle('now', on); li.classList.toggle('playing', on && player.playing);
      const ov = $('.ov', li), w = $('.row-w', li);
      if (!ov) continue;
      const state = !on ? 'play' : player.waiting ? 'wait' : player.playing ? 'on' : 'paused';
      if (ov.dataset.s !== state) { ov.dataset.s = state; ov.innerHTML = state === 'wait' ? '<span class="spin"></span>' : state === 'on' ? MG.bars + icon('pause') : icon('play'); $('.row-c', li).setAttribute('aria-label', (state === 'on' ? 'Pause ' : 'Play ') + $('b', li).firstChild.textContent); }
      if (on && !$('.w1', w)) w.insertAdjacentHTML('beforeend', svg($('.w0 path', w).getAttribute('d'), 'w1'));
      if (!on) { const p = $('.w1', w); if (p) p.remove(); w.style.removeProperty('--at'); }
    }
  }
  now.on('track', mark); now.on('state', mark);
  M.on('library', () => lists.forEach((l) => l.hearts()));
  let waited = false;
  ui.painters.add(() => {
    if (waited !== player.waiting) { waited = player.waiting; mark(); }
    const at = (player.position() / (player.duration || 1)) * 100 + '%';
    for (const l of lists) { if (!l.el.offsetParent) continue; const li = $('.row.now', l.el); if (li) $('.row-w', li).style.setProperty('--at', at); }
  });

  MG.rows = { mount, wave, svg };
})();
