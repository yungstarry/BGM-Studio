/* The frame around the pages: small interface tools (menus, dialogs, messages), the router that remembers where you were,
   the sidebar, the player bar and the keyboard shortcuts. */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, now = MG.now, player = now.player, { icon } = MG;
  const $ = (sel, root) => (root || document).querySelector(sel), $$ = (sel, root) => [...(root || document).querySelectorAll(sel)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const narrow = () => innerWidth < 760;

  // ------------------------------------------------------------------ messages
  /** A short message. o.act: {label, fn} adds a button; o.stay keeps it until done() is called. */
  function toast(msg, o = {}) {
    const el = document.createElement('div');
    el.className = 'toast'; el.setAttribute('role', 'status');
    el.innerHTML = `<span>${esc(msg)}</span>${o.act ? `<button>${esc(o.act.label)}</button>` : ''}<i></i>`;
    const box = $('#toasts');
    for (const x of [...box.children]) if ($('span', x).textContent === msg) x.remove(); // said again: once is enough
    while (box.children.length > 2) box.firstChild.remove();
    box.appendChild(el);
    let t = 0;
    const off = () => { clearTimeout(t); el.classList.add('out'); setTimeout(() => el.remove(), 180); }, later = (ms) => { clearTimeout(t); t = setTimeout(off, ms); };
    if (o.act) $('button', el).addEventListener('click', () => { off(); o.act.fn(); });
    if (!o.stay) { later(o.ms || (o.act ? 6000 : 3200)); el.addEventListener('click', off); el.dataset.brief = 1; }
    return { set(text, frac) { $('span', el).textContent = text; if (frac != null) el.style.setProperty('--p', frac); }, done(text) { $('span', el).textContent = text; el.style.removeProperty('--p'); later(3200); }, off };
  }

  /** Takes away what has been said, so that it doesn't cover what comes next. Running downloads stay. */
  toast.clear = () => $$('#toasts [data-brief]').forEach((x) => x.remove());

  // ------------------------------------------------------------------ popovers and menus (sheets from the bottom on phones)
  let pop = null;
  function closePop(back) {
    if (!pop) return;
    const p = pop; pop = null;
    p.el.remove(); if (p.shade) p.shade.remove();
    if (p.anchor) p.anchor.setAttribute('aria-expanded', 'false');
    if (back && p.anchor && p.anchor.isConnected) p.anchor.focus({ preventScroll: true });
    if (p.onClose) p.onClose();
  }
  function popover(anchor, html, o = {}) {
    if (pop && pop.anchor === anchor) { closePop(true); return null; }
    closePop();
    const el = document.createElement('div'), host = anchor.closest('dialog') || document.body, sheet = narrow();
    el.className = 'pop' + (sheet ? ' sheet' : '') + (o.cls ? ' ' + o.cls : '');
    el.setAttribute('role', o.role || 'dialog'); if (o.label) el.setAttribute('aria-label', o.label);
    el.innerHTML = (sheet && o.label ? `<p class="pop-h">${esc(o.label)}</p>` : '') + html;
    let shade = null;
    if (sheet) { shade = document.createElement('div'); shade.className = 'shade'; shade.addEventListener('click', () => closePop()); host.appendChild(shade); }
    host.appendChild(el);
    anchor.setAttribute('aria-expanded', 'true');
    pop = { el, anchor, shade, onClose: o.onClose };
    const put = () => {
      if (sheet || !anchor.isConnected) return;
      const a = anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, gap = 6;
      const x = o.end ? a.right - w : a.left, below = a.bottom + gap + h <= innerHeight - 8, y = below || a.top - gap - h < 8 ? Math.min(a.bottom + gap, innerHeight - h - 8) : a.top - gap - h;
      el.style.left = M.clamp(x, 8, innerWidth - w - 8) + 'px'; el.style.top = Math.max(8, y) + 'px';
    };
    put();
    const first = $('input:not([type=range]), [aria-checked=true], button:not([disabled])', el);
    if (first && !(sheet && first.matches('input'))) first.focus({ preventScroll: true });
    /** move: hang it on another button (the page was redrawn around it). */
    return { el, put, close: closePop, move(to) { if (!to || !pop || pop.el !== el) return; anchor = pop.anchor = to; to.setAttribute('aria-expanded', 'true'); put(); } };
  }
  addEventListener('pointerdown', (e) => { if (pop && !pop.el.contains(e.target) && !(pop.anchor && pop.anchor.contains(e.target)) && e.target !== pop.shade) closePop(); }, true);
  addEventListener('resize', () => closePop());
  /** items: {label, icon, hint, on, act, danger, disabled}, a heading as text, or null for a line. */
  function menu(anchor, items, o = {}) {
    const list = items.filter((x) => x !== undefined && x !== false);
    const p = popover(anchor, list.map((x, i) => (x === null ? '<hr>' : typeof x === 'string' ? `<p class="menu-h">${esc(x)}</p>` : `<button role="${x.on == null ? 'menuitem' : 'menuitemradio'}"${x.on == null ? '' : ` aria-checked="${!!x.on}"`} data-i="${i}" class="menu-i${x.danger ? ' danger' : ''}"${x.disabled ? ' disabled' : ''}>${x.html || (x.icon ? icon(x.icon) : '')}<span>${esc(x.label)}${x.hint ? `<small>${esc(x.hint)}</small>` : ''}</span>${x.on ? icon('check', 'tick') : ''}</button>`)).join(''), Object.assign({}, o, { role: 'menu', cls: 'menu ' + (o.cls || '') }));
    if (!p) return;
    p.el.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; const x = list[+b.dataset.i]; closePop(true); x.act(); });
  }
  addEventListener('keydown', (e) => {
    if (!pop) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closePop(true); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' || e.target.matches('input[type=range]')) return;
    const list = $$('button:not([disabled]), input:not([type=range])', pop.el), i = list.indexOf(document.activeElement);
    if (list.length) { e.preventDefault(); list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length].focus(); }
  }, true);

  // ------------------------------------------------------------------ dialogs
  function dialog(html, o = {}) {
    closePop();
    const d = document.createElement('dialog');
    d.className = 'dlg ' + (o.cls || '');
    d.innerHTML = `<button class="dlg-x" data-close aria-label="Close">${icon('close')}</button>${html}`;
    const h = $('h2', d); if (h) { h.id = 'dlg-h' + ++dialog.n; d.setAttribute('aria-labelledby', h.id); }
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { const r = d.getBoundingClientRect(); if ((e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) || e.target.closest('[data-close]')) d.close(); }); // outside of it, not on its own edge
    d.addEventListener('close', () => { closePop(); d.remove(); if (o.onClose) o.onClose(); });
    d.showModal();
    return d;
  }
  dialog.n = 0;
  const confirm = (title, text, ok, danger) => new Promise((res) => {
    let yes = false;
    const d = dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="dlg-a"><button class="btn" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'main'}" data-ok>${esc(ok)}</button></div>`, { cls: 'small', onClose: () => res(yes) });
    $('[data-ok]', d).addEventListener('click', () => { yes = true; d.close(); });
    $('[data-ok]', d).focus();
  });
  const ask = (title, o = {}) => new Promise((res) => {
    let out = null;
    const d = dialog(`<h2>${esc(title)}</h2>${o.text ? `<p>${esc(o.text)}</p>` : ''}<form><input class="field" value="${esc(o.value || '')}" placeholder="${esc(o.hint || '')}" aria-label="${esc(title)}" maxlength="${o.max || 60}" spellcheck="false"><div class="dlg-a"><button type="button" class="btn" data-close>Cancel</button><button class="btn main">${esc(o.ok || 'Save')}</button></div></form>`, { cls: 'small', onClose: () => res(out) });
    $('form', d).addEventListener('submit', (e) => { e.preventDefault(); const v = $('input', d).value.trim(); if (v) { out = v; d.close(); } });
    $('input', d).select();
  });

  // ------------------------------------------------------------------ painting: one frame loop, running only while something moves
  const painters = new Set();
  let raf = 0;
  function paint() { raf = 0; painters.forEach((fn) => fn()); if (player.playing || (player.tape && player.tape.running)) poke(); }
  const poke = () => { if (!raf) raf = requestAnimationFrame(paint); };
  ['track', 'state', 'tape', 'loop', 'mix'].forEach((ev) => now.on(ev, poke));

  // ------------------------------------------------------------------ pages and addresses
  // #/discover, #/create, #/library/...: the address holds what a page shows, so refresh and Back both work.
  const pages = {}, ROUTE = 'bgm.route.v1', SCROLL = 'bgm.scroll.v1';
  let here = null, scrolls = M.store.get(SCROLL, {});
  const parse = (hash) => { const [path, qs] = hash.replace(/^#\/?/, '').split('?'), [page, ...rest] = path.split('/'); return { page: pages[page] ? page : 'discover', rest: rest.map(decodeURIComponent), query: new URLSearchParams(qs || ''), key: path + (qs ? '?' + qs : '') }; };
  const scroller = (name) => $('[data-scroll]', pages[name].el) || pages[name].el;
  let aim = null; // set while a scroll position is still out of reach, because the page is filling up
  function scrollBack(box, y) {
    if (aim) aim();
    box.scrollTop = y;
    if (y - box.scrollTop < 2) return;
    const watch = new ResizeObserver(() => { box.scrollTop = y; if (y - box.scrollTop < 2) stop(); }), t = setTimeout(() => stop(), 8000), moves = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    const stop = (aim = () => { aim = null; watch.disconnect(); clearTimeout(t); moves.forEach((m) => removeEventListener(m, stop, true)); });
    moves.forEach((m) => addEventListener(m, stop, true));
    for (const x of box.children) watch.observe(x);
  }
  function show() {
    const code = /^#(v\d+-.+)$/.exec(location.hash), p = code && M.parseCode(decodeURIComponent(code[1]));
    if (p) { history.replaceState(null, '', '#/create'); MG.pageCode = p; }
    const to = parse(location.hash), was = here;
    here = to;
    if (!was || was.page !== to.page) {
      for (const k in pages) pages[k].el.hidden = k !== to.page;
      $$('[data-nav]').forEach((a) => { if (a.dataset.nav === to.page) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      document.body.dataset.page = to.page;
    }
    pages[to.page].show(to, was);
    scrollBack(scroller(to.page), scrolls[to.key] || 0);
    if (!was || was.page !== to.page) $$('[data-keep]', pages[to.page].el).forEach((x) => { x.scrollTop = scrolls['~' + x.dataset.keep] || 0; });
    M.store.set(ROUTE, to.key);
    title(); side(); paintBar();
  }
  /** path: 'library/saved'. replace: don't add a step for the Back button. */
  function go(path, o = {}) {
    if (!o.stay) closePop();
    if (o.top) delete scrolls[path];
    if (here && here.key === path) { if (o.top) scroller(here.page).scrollTop = 0; return; }
    if (o.replace) { const pos = here ? scroller(here.page).scrollTop : 0; if (o.keep) scrolls[path] = pos; history.replaceState(null, '', '#/' + path); show(); } else location.hash = '#/' + path;
  }
  addEventListener('hashchange', show);
  document.addEventListener('scroll', (e) => {
    if (!here || aim || !e.target.dataset) return;
    const k = e.target.dataset.keep ? '~' + e.target.dataset.keep : e.target === scroller(here.page) ? here.key : '';
    if (!k) return;
    delete scrolls[k]; scrolls[k] = Math.round(e.target.scrollTop);
    M.soon('scroll', () => { const keys = Object.keys(scrolls); keys.slice(0, -30).forEach((x) => delete scrolls[x]); M.store.set(SCROLL, scrolls); }, 400);
  }, true);
  const title = () => { const t = now.track; document.title = (t && player.playing ? t.name + ' · ' : here && pages[here.page].title ? pages[here.page].title + ' · ' : '') + 'BGM Studio'; };
  now.on('state', title); now.on('track', title);

  // ------------------------------------------------------------------ sidebar
  function side() {
    const cols = M.lib.collections(), at = here && here.page === 'library' && here.rest[0] === 'c' ? here.rest[1] : null;
    $('#cols').innerHTML = cols.map((c) => `<a href="#/library/c/${encodeURIComponent(c)}"${c === at ? ' aria-current="page"' : ''} title="${esc(c)}" aria-label="${esc(c)}"><i style="--c:${tone(c)}"></i><span>${esc(c)}</span><small>${M.lib.inCollection(c).length || ''}</small></a>`).join('') || '<p>Group tracks by client or project.</p>';
    $('#folder span').textContent = (MG.host ? MG.host.folder : M.folderName()) || 'Downloads';
  }
  const TONES = ['#FF7A59', '#F5B83D', '#4CC38A', '#5B9DFF', '#B58CFF', '#E8B4CF', '#7CE3FF', '#D6F23C'];
  const tone = (name) => TONES[[...name].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % TONES.length];
  M.on('library', side); M.on('folder', side);
  async function newCollection(t) {
    const name = await ask('New collection', { hint: 'Client or project name', ok: 'Create', max: 40 });
    if (!name) return null;
    M.lib.addCollection(name);
    if (t && !(M.lib.get(t.id) || { cols: [] }).cols.includes(name)) { M.lib.toggleIn(t, name); toast(`Added to ${name}`); }
    return name;
  }
  async function pickFolder() {
    if (MG.host) { MG.host.pickFolder($('#folder')); return; }
    if (!M.canPickFolder) { toast(M.TOUCH ? 'On phones, use Share to save into Files or your editing app.' : 'This browser saves everything to your Downloads folder. Chrome and Edge let you choose one.'); return; }
    try { toast(`Downloads will be saved to “${await M.chooseFolder()}”`); } catch (e) { if (e.name !== 'AbortError') toast('That folder could not be used: ' + e.message); }
  }

  // ------------------------------------------------------------------ what you can do with any track
  const heart = (t) => {
    if (M.lib.isSaved(t.id)) { const was = M.lib.unsave(t.id); toast(was.dl ? 'Removed from Saved. It’s still under Downloaded.' : 'Removed from your library', { act: { label: 'Undo', fn: () => M.lib.putBack(was) } }); return; }
    M.lib.save(t, now.is(t.id) ? now.mix : null); toast('Saved to your library', { act: { label: 'Add to collection', fn: () => collect(t) } });
  };
  function collect(t, anchor) {
    const pickHere = (el) => menu(el, ['Add to collection', ...M.lib.collections().map((c) => ({ label: c, html: `<i class="dot" style="--c:${tone(c)}"></i>`, on: (M.lib.get(t.id) || { cols: [] }).cols.includes(c), act: () => toast(M.lib.toggleIn(t, c) ? `Added to ${c}` : `Removed from ${c}`) })), { label: 'New collection…', icon: 'plus', act: () => newCollection(t) }], { label: 'Add to collection', end: true });
    if (!M.lib.collections().length) newCollection(t); else pickHere(anchor && anchor.isConnected ? anchor : narrow() ? $('#tabs') : $('#colNew'));
  }
  const KINDS = { wav: 'WAV', studio: 'studio WAV', stems: 'instrument files', cuts: 'cut-downs' };
  const making = new Set();
  /** Makes the files of a track and saves them, showing progress. toApp: hand them to another app instead. */
  async function download(t, kind = 'wav', toApp) {
    const key = t.id + kind;
    if (making.has(key)) return;
    const mix = now.mixOf(t.id);
    if (!M.gains(mix).some((g) => g > 0)) { toast('Every instrument is off. Turn one on first.'); return; }
    making.add(key);
    const m = toast(`Making the ${KINDS[kind]} of ${t.name}`, { stay: true });
    try {
      const files = await M.filesOf(t, kind, mix, (p) => m.set(`Making the ${KINDS[kind]} of ${t.name}`, p));
      if (toApp) { await share(files, t.name); m.off(); } else { const where = await M.saveFiles(files); m.done(files.length > 1 ? `${files.length} files saved to ${where}` : `Saved to ${where}`); }
      M.lib.downloadedNow(t);
    } catch (e) {
      if (e.name === 'AbortError') m.off(); else { console.error(e); m.done(navigator.onLine === false ? 'You’re offline, and this track’s instruments aren’t on this device yet.' : 'That didn’t work. Check your connection and try again.'); }
    } finally { making.delete(key); }
  }
  /** One WAV after another, each with its own mix. */
  async function downloadAll(list) {
    if (making.has('all') || !list.length) return;
    making.add('all');
    const m = toast(`Making 1 of ${list.length}`, { stay: true });
    let n = 0, where = '';
    try {
      for (const [i, t] of list.entries()) {
        const mix = now.mixOf(t.id), say = (p) => m.set(`Making ${i + 1} of ${list.length}: ${t.name}`, (i + p) / list.length);
        if (!M.gains(mix).some((g) => g > 0)) continue;
        say(0); where = await M.saveFiles(await M.filesOf(t, 'wav', mix, say)); n++;
        M.lib.downloadedNow(t);
      }
      m.done(`${n} ${n === 1 ? 'file' : 'files'} saved to ${where}`);
    } catch (e) { if (e.name !== 'AbortError') console.error(e); m.done(`${n} of ${list.length} saved. Check your connection, then try again.`); } finally { making.delete('all'); }
  }
  /** The playhead lies over the ends of an effect, where its length is pulled: a press right beside the line is for that end, one on the line for the line.
      A finger covers both: it takes the end of the chosen effect, and the line by its top or beside the effect. True when it was passed on. */
  function handOn(e, box) {
    const l = e.target.getBoundingClientRect(); if (e.pointerType !== 'touch' && Math.abs(e.clientX - l.left - l.width / 2) < 3) return false;
    const u = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.matches('.fc u') && box.contains(x)); if (!u) return false;
    e.preventDefault(); u.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, button: 0, buttons: e.buttons, shiftKey: e.shiftKey, altKey: e.altKey, clientX: e.clientX, clientY: e.clientY })); return true;
  }
  const canShare = (() => { try { return M.TOUCH && !!navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'])], 'x.wav', { type: 'audio/wav' })] }); } catch (e) { return false; } })();
  /** Hands a finished file to another app. */
  const share = (list, title) => navigator.share({ files: list.map((f) => new File([f.blob], f.name, { type: 'audio/wav' })), title });
  const files = (t) => [
    ...(MG.host ? [...MG.host.songActions(t), 'Save as a file'] : []),
    { label: 'WAV', hint: 'Your mix, ready for any editor', icon: 'download', act: () => download(t, 'wav') },
    { label: 'Studio WAV', hint: '24-bit, 48 kHz', icon: 'video', act: () => download(t, 'studio') },
    { label: 'Each instrument on its own', hint: now.mixOf(t.id).fx.length ? 'Up to 5 WAV files, and one with the effects' : 'Up to 5 WAV files', icon: 'create', act: () => download(t, 'stems') },
    { label: 'Short versions', hint: '0:15, 0:30 and 1:00, each with an ending', icon: 'scissors', act: () => download(t, 'cuts') },
    canShare && { label: 'Share…', hint: 'Send it to another app', icon: 'share', act: () => download(t, 'wav', true) },
  ];
  async function copyCode(t) {
    const mix = now.mixOf(t.id), own = mix.fx.some((c) => MG.fx.KINDS[c.k].own), code = M.codeOf(t.settings, mix), url = /^https?:/.test(location.protocol) ? location.origin + location.pathname + '#' + code : code;
    try { await navigator.clipboard.writeText(url); toast((url === code ? 'Track code copied' : 'Link copied. It opens this exact track on any device.') + (own ? '. Your own sounds stay on this computer: they aren’t in it' : '')); } catch (e) { ask('Copy this track code', { value: url, ok: 'Done', max: 4000 }); }
  }
  const edit = (t) => { MG.studio.open(t); go('create'); };
  const similar = (t) => go('discover?like=' + encodeURIComponent(M.codeOf(t.settings)), { top: true });
  async function rename(t) { const name = await ask('Rename track', { value: t.name }); if (name) { M.lib.rename(t, name); if (now.is(t.id)) now.track.name = name; M.emit('renamed'); paintBar(); } }
  /** The full menu of a track. o.more: extra entries for one page. */
  const trackMenu = (anchor, t, o = {}) => menu(anchor, [
    here.page !== 'create' && { label: 'Edit in Create', icon: 'edit', act: () => edit(t) },
    { label: 'Turn into…', hint: 'The same tune in another style', icon: 'turn', act: () => MG.studio.turn(t) },
    MG.studio.canRenew(t) && { label: 'Newer sound', hint: 'The same tune, deeper and fuller', icon: 'take', act: () => MG.studio.renew(t) },
    { label: M.lib.isSaved(t.id) ? 'Remove from library' : 'Save to library', icon: M.lib.isSaved(t.id) ? 'hearted' : 'heart', act: () => heart(t) },
    { label: 'Add to collection…', icon: 'collection', act: () => collect(t, anchor) },
    { label: 'Find similar tracks', icon: 'similar', act: () => similar(t) },
    { label: 'Rename…', icon: 'rename', act: () => rename(t) },
    { label: /^https?:/.test(location.protocol) ? 'Copy link to this track' : 'Copy track code', icon: 'link', act: () => copyCode(t) },
    ...(o.more || []),
    ...(o.files === false ? [] : MG.host ? files(t) : ['Download', ...files(t)]),
  ], { label: t.name, end: true });

  // ------------------------------------------------------------------ a waveform to scrub: recorded parts brighter, played parts in the track's colour
  function scrubber(box, o = {}) {
    const cv = document.createElement('canvas'), tip = document.createElement('span');
    tip.className = 'tip'; box.append(cv, tip); box.classList.add('scrub');
    box.setAttribute('role', 'slider'); box.setAttribute('aria-label', 'Position in the track'); box.tabIndex = 0;
    let wf = null, of = '', hover = -1, drag = false, gap = null, room = 0;
    const at = (e) => { const r = box.getBoundingClientRect(); return M.clamp((e.clientX - r.left) / r.width, 0, 1); };
    const point = (e) => { hover = at(e); tip.textContent = M.fmt(hover * player.duration); tip.style.left = hover * 100 + '%'; poke(); };
    box.addEventListener('pointerdown', (e) => { if (!player.loaded || e.button) return; drag = true; box.setPointerCapture(e.pointerId); point(e); });
    box.addEventListener('pointermove', (e) => { if (player.loaded && (drag || e.pointerType === 'mouse')) point(e); });
    const end = (e) => { if (drag && e.type === 'pointerup') player.seek(at(e) * player.duration); drag = false; if (e.pointerType !== 'mouse') hover = -1; poke(); };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
    box.addEventListener('pointerleave', () => { if (!drag) { hover = -1; poke(); } });
    box.addEventListener('keydown', (e) => { const d = { ArrowLeft: -5, ArrowRight: 5 }[e.key]; if (d && player.loaded) { e.preventDefault(); e.stopPropagation(); player.seek(player.position() + d); } });
    function draw() {
      const w = cv.clientWidth, h = cv.clientHeight, t = now.track;
      if (!w || !t || !player.tape) return;
      if (of !== t.id) { of = t.id; wf = [...MG.CINE.scoreWave(M.song(t.settings), 160)].map((c) => parseInt(c, 36) / 35); }
      const dpr = devicePixelRatio || 1, g = cv.getContext('2d'), W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      const dur = player.duration, p = (drag ? hover : player.position() / dur) * w, tp = player.tape, lanes = tp.lanes.map((l) => tp.spans(l)), n = Math.floor(w / 3), l = player.loop, partly = now.loop === 'section' && l, tint = MG.cover.tint(t.art, '#0c0c0d');
      if (!gap || room !== n || gap.of !== t.id) { room = n; gap = M.gaps(t.cuts, n); gap.of = t.id; }
      if (partly) { g.fillStyle = 'rgba(255,255,255,.09)'; g.fillRect((l.start / dur) * w, 0, ((l.end - l.start) / dur) * w, h); }
      for (let i = 0; i < n; i++) {
        if (gap.has(i)) continue;
        const x = (i / n) * w, a = Math.floor((i / n) * 160), b = Math.max(a + 1, Math.floor(((i + 1) / n) * 160)), smp = ((i + 0.5) / n) * tp.length;
        let v = 0; for (let k = a; k < b; k++) v = Math.max(v, wf[k]);
        const y = Math.max(1, v * (h / 2 - 1)), have = lanes.every((q) => q.some(([s, e]) => s <= smp && e >= smp));
        g.fillStyle = x + 1 <= p ? tint : hover >= 0 && x <= hover * w ? '#C9C7C2' : have ? '#87868A' : '#3E3E43';
        g.fillRect(x, h / 2 - y, 2, y * 2);
      }
      if (t.peak != null) { g.fillStyle = (t.peak / dur) * w <= p ? tint : '#87868A'; const x = (t.peak / dur) * w; g.beginPath(); g.moveTo(x - 3.5, 0); g.lineTo(x + 4.5, 0); g.lineTo(x + 0.5, 5); g.fill(); }
      box.setAttribute('aria-valuemax', Math.round(dur)); box.setAttribute('aria-valuenow', Math.round(player.position())); box.setAttribute('aria-valuetext', M.fmt(player.position()) + ' of ' + M.fmt(dur));
      if (o.onDraw) o.onDraw();
    }
    painters.add(draw);
    new ResizeObserver(poke).observe(box);
    return { draw, off: () => painters.delete(draw) };
  }

  // ------------------------------------------------------------------ player bar
  const bar = $('#bar');
  const playIcon = () => (player.waiting ? '<span class="spin"></span>' : icon(player.playing ? 'pause' : 'play'));
  function paintBar() {
    const t = now.track;
    // the score in Create has its own transport, so the bar steps aside while that track is the one playing
    const own = here && here.page === 'create' && MG.studio.track && t && MG.studio.track.id === t.id;
    bar.hidden = !t || !!own; document.body.classList.toggle('has-bar', !bar.hidden);
    if (!t) return;
    if (bar.dataset.id !== t.id) { bar.dataset.id = t.id; $('.bar-cover', bar).innerHTML = MG.cover.art(t.art); }
    $('.bar-name', bar).textContent = t.name; $('.bar-style', bar).textContent = t.styleName;
    $('.bar-dur', bar).textContent = M.fmtLen(player.duration, t.settings.frameRate);
    bar.style.setProperty('--tint', MG.cover.tint(t.art, '#0c0c0d'));
    const like = $('[data-do=heart]', bar), saved = M.lib.isSaved(t.id);
    like.innerHTML = icon(saved ? 'hearted' : 'heart'); like.setAttribute('aria-pressed', saved); like.title = saved ? 'In your library' : 'Save to library';
    barState();
  }
  function barState() {
    $$('[data-do=play]').forEach((b) => { b.innerHTML = playIcon(); b.setAttribute('aria-label', player.playing ? 'Pause' : 'Play'); });
    $$('[data-do=next]').forEach((b) => { b.disabled = !now.canStep(1); });
    $$('[data-do=loop]').forEach((b) => { b.setAttribute('aria-pressed', now.loop !== 'off'); b.title = now.loop === 'section' ? 'Looping a section. Click to stop' : now.loop === 'track' ? 'Looping this track' : 'Loop this track'; });
    bar.classList.toggle('waiting', player.waiting);
  }
  let clock = '';
  painters.add(() => {
    if (!now.track) return;
    const p = player.position(), txt = M.fmt(p);
    if (txt !== clock) { clock = txt; $$('.bar-now').forEach((el) => { el.textContent = txt; }); }
    bar.style.setProperty('--at', (p / (player.duration || 1)) * 100 + '%');
    if (bar.classList.contains('waiting') !== player.waiting) barState();
  });
  now.on('track', paintBar); now.on('state', () => { barState(); poke(); }); now.on('loop', barState); now.on('queue', barState); M.on('library', paintBar);
  now.on('error', () => toast(navigator.onLine === false ? 'You’re offline, and this track’s instruments aren’t on this device yet.' : 'The instruments could not load. Check your connection and try again.'));
  const vol = $('#vol');
  const paintVol = () => { const v = Math.round(player.volume * 100); vol.value = v; vol.style.setProperty('--p', v + '%'); $('[data-do=mute]', bar).innerHTML = icon(v ? 'volume' : 'muted'); };
  let loud = 0.8;
  vol.addEventListener('input', () => now.setVolume(vol.value / 100));
  now.on('volume', paintVol);
  const mute = () => { if (player.volume > 0) { loud = player.volume; now.setVolume(0); } else now.setVolume(loud || 0.8); };
  /** The volume as a small popover, for places without the player bar. */
  function volume(anchor) {
    const p = popover(anchor, `<button class="ib" data-v="mute" aria-label="Mute"></button><input type="range" min="0" max="100" aria-label="Volume">`, { cls: 'volp', label: 'Volume' });
    if (!p) return;
    const r = $('input', p.el), draw = () => { const v = Math.round(player.volume * 100); r.value = v; r.style.setProperty('--p', v + '%'); $('button', p.el).innerHTML = icon(v ? 'volume' : 'muted'); };
    r.addEventListener('input', () => { now.setVolume(r.value / 100); draw(); });
    $('button', p.el).addEventListener('click', () => { mute(); draw(); });
    draw(); r.focus({ preventScroll: true });
  }
  const cycleLoop = () => now.setLoop(now.loop === 'off' ? 'track' : 'off');

  function upNext(anchor) {
    const list = now.upNext.slice(0, 30);
    const p = popover(anchor, `<p class="menu-h">Up next</p>` + (list.length ? list.map((t, i) => `<button class="menu-i q" data-i="${i}"><span class="mini">${MG.cover.art(t.art)}</span><span>${esc(t.name)}<small>${esc(t.styleName)} · ${M.fmt(t.settings.duration)}</small></span></button>`).join('') : '<p class="none">Nothing yet. Play a track from Discover or your library and the ones below it follow.</p>'), { cls: 'menu queue', label: 'Up next', end: true });
    if (p) p.el.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { closePop(true); now.open(list[+b.dataset.i]); } });
  }

  // ------------------------------------------------------------------ the full player on phones
  function fullPlayer() {
    const t = now.track;
    if (!t) return;
    const d = dialog(`<div class="full-art"></div><div class="full-t"><div><h2></h2><p></p></div><button class="ib" data-do="heart"></button></div><div class="full-scrub"></div><div class="full-time"><span class="bar-now">${M.fmt(player.position())}</span><span class="full-dur"></span></div>
      <div class="full-ctl"><button class="ib" data-do="loop" aria-label="Loop">${icon('loop')}</button><button class="ib" data-do="prev" aria-label="Previous">${icon('prev')}</button><button class="playb big" data-do="play"></button><button class="ib" data-do="next" aria-label="Next">${icon('next')}</button><button class="ib" data-do="queue" aria-label="Up next">${icon('queue')}</button></div>
      <div class="full-a"><button class="btn" data-do="edit">${icon('edit')}Edit</button><button class="btn" data-do="files">${icon('download')}Download</button><button class="btn" data-do="more">${icon('more')}More</button></div>`, { cls: 'full', onClose: () => { s.off(); painters.delete(sync); } });
    const s = scrubber($('.full-scrub', d));
    let id = '';
    const sync = () => {
      const x = now.track; if (!x) { d.close(); return; }
      const saved = M.lib.isSaved(x.id), k = x.id + saved;
      if (k === id) return; id = k;
      $('.full-art', d).innerHTML = MG.cover.art(x.art); $('h2', d).textContent = x.name; $('.full-t p', d).textContent = `${x.styleName} · ${x.bpm} BPM · ${x.keyName}`; $('.full-dur', d).textContent = M.fmtLen(player.duration, x.settings.frameRate);
      $('[data-do=heart]', d).innerHTML = icon(saved ? 'hearted' : 'heart');
    };
    painters.add(sync); sync(); barState(); poke();
    d.addEventListener('click', acts);
  }

  // ------------------------------------------------------------------ buttons shared by the bar, the full player and the sidebar
  function acts(e) {
    const b = e.target.closest('[data-do]');
    if (!b) return;
    const t = now.track, dlg = b.closest('dialog');
    ({
      play: () => { player.unlock(); player.toggle(); }, prev: () => now.step(-1), next: () => now.step(1), loop: cycleLoop, mute, queue: () => upNext(b),
      heart: () => heart(t), edit: () => { if (dlg) dlg.close(); edit(t); }, files: () => menu(b, files(t), { label: MG.host ? 'Add to timeline' : 'Download', end: true }), more: () => trackMenu(b, t, { files: false }), full: () => (narrow() ? fullPlayer() : edit(t)),
      folder: pickFolder, about, keys: shortcuts, newcol: () => newCollection(),
    }[b.dataset.do] || (() => {}))();
    e.stopPropagation();
  }
  document.addEventListener('click', (e) => { if (!e.target.closest('dialog')) acts(e); });

  function about() {
    dialog(`<h2>Can I use this music on YouTube?</h2>
      <p class="lead">Yes, also in videos that earn money, ads and client work. You don’t have to credit anyone.</p>
      <h3>Why it’s safe</h3>
      <p>Every track is composed on your device by music rules plus chance. It contains no loops or parts of anyone’s songs, and no AI trained on other people’s music.</p>
      <p>The instruments are recordings of single notes and drum hits from free libraries that allow any use. <a href="samples/CREDITS.md" target="_blank" rel="noopener">See every source</a></p>
      <h3>Copyright claims</h3>
      <p>YouTube finds claims by matching your sound against registered music. Your tracks aren’t registered anywhere, so there is nothing to match.</p>
      <h3>Two rules to keep it that way</h3>
      <ul><li>Don’t register these tracks with a music distributor or Content ID. That is how other people’s videos get claimed.</li><li>Keep the track’s link in your notes. It recreates the track, so you can always show how you made it.</li></ul>`, { cls: 'about' });
  }
  const KEYS = [['Space', 'Play or pause'], ['← →', 'Back or forward 5 seconds'], ['N', 'Next track'], ['P', 'Previous track'], ['L', 'Loop'], ['M', 'Mute'], ['S', 'Save to library'], ['E', 'Edit in Create'], ['T', 'Turn it into another style'], ['/', 'Search'], ['C', 'Compose a new track'], ['1 to 5', 'Instruments on or off, in Create'], ['V', 'New version of a sound effect'], ['R', 'Reverse a sound effect'], ['Alt ↑ ↓', 'Move an effect to another layer, on a song or in a stack'], ['Ctrl Z', 'Undo the last change, in Create and in a stack of effects'], ['Ctrl D', 'Duplicate an effect, on a song or in a stack'], ['Ctrl V', 'Use a picture of a song you copied'], ['?', 'This list']];
  function shortcuts() { dialog(`<h2>Keyboard shortcuts</h2><dl class="keys">${KEYS.map(([k, v]) => `<dt>${k.split(' ').map((x) => (x === 'to' ? x : `<kbd>${esc(x)}</kbd>`)).join(' ')}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`, { cls: 'small' }); }
  let keyed = false; // whether the person gets around with the keyboard. The browser's own :focus-visible turns true with any key, also right after a mouse click
  addEventListener('pointerdown', () => { keyed = false; }, true); addEventListener('keydown', (e) => { if (/^(Tab|Arrow|Enter|Home|End)/.test(e.key)) keyed = true; }, true);
  addEventListener('keydown', (e) => {
    const plain = e.target.matches('input[type=range]') ? !/^(Arrow|Page|Home|End)/.test(e.key) : e.target.matches('input[type=checkbox], input[type=radio]') && e.code !== 'Space' && !/^Arrow/.test(e.key); // a slider that was just moved takes no letters
    if (e.defaultPrevented || (!plain && e.target.closest('input, textarea, select, [contenteditable]')) || (e.target.closest('dialog') && !e.target.closest('.full')) || pop) return;
    const k = e.key.toLowerCase(), t = now.track;
    if (e.code === 'Space' && e.target.closest('button, a, [role=slider]') && !e.target.closest('[data-do=play], .scrub') && keyed) return; // someone is working with the keyboard: the button gets it
    if (pages[here.page].key && pages[here.page].key(e, k)) { e.preventDefault(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space') { if (t) { e.preventDefault(); player.unlock(); player.toggle(); } return; }
    const fn = { '/': () => { go('discover'); setTimeout(() => $('#q').focus(), 30); }, '?': shortcuts, c: () => { go('create'); MG.studio.compose(); }, m: mute }[k] || (t && { arrowleft: () => player.seek(player.position() - 5), arrowright: () => player.seek(player.position() + 5), n: () => now.step(1), p: () => now.step(-1), l: cycleLoop, s: () => heart(t), e: () => edit(t), t: () => MG.studio.turn(t) }[k]);
    if (fn) { e.preventDefault(); fn(); }
  });

  /** The name of a section, written so that it fits into its block: in narrower letters or shorter where there is little room, else left out. Gives {text, wide (css font-stretch)} */
  const pen = document.createElement('canvas').getContext('2d'), WIDTHS = [['normal', '103%'], ['condensed', '75%'], ['extra-condensed', '62.5%']];
  function fitName(name, room, extra) {
    const fits = (text, w) => { pen.font = 'normal 640 10px Archivo, sans-serif'; pen.font = WIDTHS[w][0] + ' 640 10px Archivo, sans-serif'; return pen.measureText(text.toUpperCase()).width + text.length * 0.35 <= room ? { text, wide: WIDTHS[w][1] } : null; };
    return (extra && fits(name + extra, 0)) || fits(name, 0) || fits(name, 1) || (name === 'Instrumental' ? fits('Instr.', 0) || fits('Instr.', 1) || fits('Instr.', 2) : fits(name, 2)) || { text: '', wide: '' };
  }
  MG.ui = { handOn, fitName, $, $$, esc, toast, popover, closePop, menu, dialog, confirm, ask, painters, poke, scrubber, go, narrow, heart, collect, newCollection, download, downloadAll, files, share, canShare, copyCode, edit, similar, rename, trackMenu, tone, playIcon, about, volume, get here() { return here; }, title };
  /** Called once every page has been set up. */
  MG.start = function (list) {
    Object.assign(pages, list);
    for (const k in pages) pages[k].el = $('#p-' + k);
    for (const k in pages) if (pages[k].init) pages[k].init(pages[k].el);
    scrubber($('.bar-line .line', bar)); paintVol(); side();
    now.restore(); paintBar();
    if (!/^#(\/|v\d)/.test(location.hash)) { const was = M.store.get(ROUTE, ''); history.replaceState(null, '', '#/' + (was || 'discover')); }
    show(); poke();
    document.body.classList.add('ready');
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  };
})();
