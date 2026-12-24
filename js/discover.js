/* Discover: find a track by describing it, by browsing, or by filtering. Everything a visitor chooses is part of the
   page's address (#/discover?mood=Happy&fit=30), so refresh, Back and shared links all lead to the same list. */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, C = MG.CINE, now = MG.now, ui = MG.ui, { esc, $, $$ } = ui, { icon } = MG;
  const PAGE = 30, FRESH = 'bgm.fresh.v1', HOME = 'bgm.discover.v1';
  const SPEED = { Slow: [0, 79], Medium: [80, 109], Fast: [110, 139], 'Very fast': [140, 999] }, SPEED_SAY = { Slow: 'under 80 BPM', Medium: '80–109', Fast: '110–139', 'Very fast': '140 and up' }, STARTS = MG.FORM.STARTS;
  const KINDS = [
    ['use', 'Made for', (t) => [t.use]], ['genre', 'Genre', (t) => t.genres], ['mood', 'Mood', (t) => t.moods], ['inst', 'Instruments', (t) => t.inst],
    ['speed', 'Speed', (t) => Object.keys(SPEED).filter((k) => t.bpm >= SPEED[k][0] && t.bpm <= SPEED[k][1])], ['start', 'Start', (t) => (t.start ? [STARTS[t.start]] : [])], ['key', 'Key', (t) => [t.key, t.minor ? 'Any minor' : 'Any major']], ['shape', 'Shape', (t) => [C.SHAPES[t.shape]]],
  ];
  const SORTS = { mix: 'Mixed', slow: 'Slowest first', fast: 'Fastest first', short: 'Shortest first', long: 'Longest first', name: 'Name' };
  const LENGTHS = [15, 30, 45, 60, 90, 120, 150, 180];
  let el, list, shown = PAGE, results = [], key = null, fresh = [];
  let S = blank(); // what the address says: {q, sort, fit, like, use:[], genre:[], ...}
  function blank() { return Object.assign({ q: '', sort: 'mix', fit: 0, like: '' }, Object.fromEntries(KINDS.map(([k]) => [k, []]))); }
  const isHome = (s = S) => !s.q && !s.like && KINDS.every(([k]) => !s[k].length);

  // ------------------------------------------------------------------ the address
  function read(query) {
    const s = blank();
    s.q = query.get('q') || ''; s.like = query.get('like') || ''; s.sort = SORTS[query.get('sort')] ? query.get('sort') : 'mix';
    s.fit = query.get('fit') ? M.fitLength(+query.get('fit'), 30, 0) : 0;
    for (const [k] of KINDS) s[k] = query.getAll(k);
    return s;
  }
  function write(s) {
    const q = new URLSearchParams();
    if (s.q) q.set('q', s.q); if (s.like) q.set('like', s.like); if (s.sort !== 'mix') q.set('sort', s.sort); if (s.fit) q.set('fit', s.fit);
    for (const [k] of KINDS) s[k].forEach((v) => q.append(k, v));
    const t = q.toString();
    return 'discover' + (t ? '?' + t : '');
  }
  /** Change the page. A step for the Back button is only added when leaving the front page. */
  function set(change, o = {}) { const s = Object.assign({}, S, change); shown = PAGE; ui.go(write(s), { replace: !(isHome() && !isHome(s)) || o.quiet, top: !o.keep, keep: o.keep, stay: o.stay }); }

  // ------------------------------------------------------------------ finding tracks
  const text = (t) => t.words || (t.words = ' ' + [t.name, t.styleName, t.use, t.keyName, C.SHAPES[t.shape], ...t.genres, ...t.moods, ...t.inst].join(' ').toLowerCase().replace(/[^a-z0-9&#’'-]+/g, ' ') + ' ');
  const FILLER = new Set('a an the for and with music song track some of to my video in on'.split(' '));
  const all = () => fresh.concat(M.catalogue());
  /** Tracks need every chosen instrument, but any one of the chosen genres, moods, keys and so on. */
  const fits = (t, skip) => KINDS.every(([k, , get]) => { if (k === skip || !S[k].length) return true; const have = get(t); return k === 'inst' ? S[k].every((x) => have.includes(x)) : S[k].some((x) => have.includes(x)); });
  const both = (a, b) => a.filter((x) => b.includes(x)).length;
  let asked = null; // what the search words mean
  function find() {
    let pool = all().filter((t) => fits(t));
    asked = null;
    if (S.like) {
      const p = M.parseCode(S.like), me = p && (all().find((t) => M.codeOf(t.settings) === M.codeOf(p.settings)) || M.track(p.settings));
      if (me) {
        const like = (t) => both(t.genres, me.genres) * 2 + both(t.moods, me.moods) * 2.5 + both(t.inst, me.inst) * 0.6 + (t.shape === me.shape) + (t.minor === me.minor) - Math.abs(t.bpm - me.bpm) / 18;
        // closest first, but each style loses a little every time it appears, so the list isn't all one style
        const seen = {}, rest = pool.filter((t) => t.id !== me.id).map((t) => [like(t), t]), out = [me], worth = (x) => x[0] - 2.6 * (seen[x[1].styleName] || 0);
        while (out.length < 31 && rest.length) { let b = 0; for (let i = 1; i < rest.length; i++) if (worth(rest[i]) > worth(rest[b])) b = i; const t = rest.splice(b, 1)[0][1]; seen[t.styleName] = (seen[t.styleName] || 0) + 1; out.push(t); }
        asked = { like: me };
        return out;
      }
    }
    if (S.q) {
      const d = MG.describe(S.q), words = S.q.toLowerCase().split(/[\s,]+/).filter((w) => w && !FILLER.has(w)), top = d.rank.length ? d.rank[0].score : 0, style = new Map(d.rank.map((r) => [r.style + r.flavor, r.score / top]));
      const known = words.map((x) => MG.describe(x).rank.length > 0); // words that say something about the music have to match whole: “war” isn't “warm”
      const key = /(?:^|\s)([a-g][#b]? (?:major|minor))/.exec(S.q.toLowerCase());
      const score = (t) => {
        const w = text(t), hits = words.filter((x, i) => w.includes(' ' + x + (known[i] ? ' ' : ''))).length;
        let s = (style.get(t.settings.style + t.settings.flavor) || 0) * 5 + (hits / Math.max(1, words.length)) * 3;
        if (d.lead && t.inst.join(' ').toLowerCase().includes(C.LEADS[d.lead].toLowerCase().split(' ').pop())) s += 1.2;
        if (d.scale) s += t.minor === (d.scale === 'minor') ? 0.5 : -0.5;
        if (d.bpm) s -= Math.min(3, Math.abs(t.bpm - d.bpm) / 12); else if (d.pace) s += d.pace * (t.bpm - 95) / 60;
        if (d.push) s += d.push * (t.settings.energy - 6) / 6;
        if (d.push < 0) s -= Math.max(0, t.bpm - 96) / 14; // calm things aren't fast
        else if (d.push > 0) s -= Math.max(0, 96 - t.bpm) / 30;
        if (d.start) s += t.start === d.start || (d.start === 'cold' && t.start === 'hit') ? 1.5 : 0;
        if (d.shape) s += t.shape === d.shape ? 1 : 0;
        if (key && t.keyName.toLowerCase() === key[1]) s += 6;
        return s;
      };
      // somebody typing a title finds that track first, whatever it sounds like; it doesn't push the others out
      const q = ' ' + S.q.toLowerCase().trim(), title = words.length > 1 || !known[0], named = (t) => title && (' ' + t.name.toLowerCase()).includes(q);
      const ranked = pool.map((t) => { const s = score(t); return [s, t, named(t) ? s + 9 : s]; }).sort((a, b) => b[2] - a[2]), best = Math.max(0, ...ranked.map((x) => x[0])), hit = ranked.length && ranked[0][2] > ranked[0][0];
      asked = { d, any: best >= 2 || hit };
      pool = best < 2 && !hit ? [] : ranked.filter((x) => x[2] > x[0] || x[0] > Math.max(1.6, best * 0.5)).map((x) => x[1]);
    }
    const by = { slow: (a, b) => a.bpm - b.bpm, fast: (a, b) => b.bpm - a.bpm, short: (a, b) => a.settings.duration - b.settings.duration, long: (a, b) => b.settings.duration - a.settings.duration, name: (a, b) => a.name.localeCompare(b.name) }[S.sort];
    return by ? pool.sort(by) : pool;
  }
  const length = () => S.fit || (asked && asked.d && asked.d.duration) || 0;

  // ------------------------------------------------------------------ front page: today's sleeves and the browse tiles
  // twelve tiles each: that fills whole rows of 2, 3, 4 and 6
  const tiles = (list) => list.split(' ').map((k) => [MG.STYLES[k].name, k, k === 'cinematic' ? 6 : 0]);
  const TABS = {
    video: ['Your video', 'use', () => tiles('podcast action talking tech realestate wedding fitness food fashion gaming docu kids')],
    sound: ['Sound', 'use', () => tiles('action launch upbeat chill epic cinematic travel suspense hiphop afro corporate gaming')],
    genre: ['Genre', 'genre', () => [['Pop', 'upbeat', 0], ['Hip-hop', 'hiphop', 1], ['Rock', 'launch', 4], ['Drum & bass', 'action', 4], ['Lo-fi', 'chill', 0], ['Afrobeats', 'afro', 0], ['House', 'fashion', 0], ['EDM', 'launch', 0], ['Trailer', 'cinematic', 15], ['Orchestral', 'cinematic', 4], ['Jazz', 'talking', 4], ['Ambient', 'cinematic', 1]]],
    mood: ['Mood', 'mood', () => [['Energetic', 'fitness', 0], ['Intense', 'action', 0], ['Happy', 'upbeat', 1], ['Relaxed', 'chill', 4], ['Romantic', 'wedding', 0], ['Confident', 'hiphop', 0], ['Hopeful', 'corporate', 3], ['Dreamy', 'cinematic', 6], ['Epic', 'epic', 1], ['Dark', 'action', 9], ['Tense', 'suspense', 0], ['Playful', 'kids', 0]]],
  };
  let tab = 'video';
  const sleeve = (t, i) => {
    const long = Math.max(...t.name.split(' ').map((w) => w.length)), size = Math.min(15.5, 84 / (long * 0.56));
    return `<button class="sleeve" data-i="${i}" data-id="${esc(t.id)}" aria-label="Play ${esc(t.name)}, ${esc(t.styleName)}"><span class="slv">${MG.cover.art(t.art, { top: 38 })}<b style="color:${MG.cover.title(t.art)};font-size:${size.toFixed(1)}cqw">${esc(t.name).replace(' ', '<br>')}</b><span class="ov">${icon('play')}</span></span><span class="slv-t"><span>${esc(t.styleName)}</span><small>${M.fmt(t.settings.duration)}</small></span></button>`;
  };
  let today = null;
  /** Six tracks written for today's date: the same for everyone, gone tomorrow. At least two of them are fast. */
  function todays() {
    if (today) return today;
    const d = new Date(), day = d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate(), r = new MG.RNG(day, 'today'), pool = MG.STYLE_ORDER.filter((k) => k !== 'action'), fast = (k) => MG.STYLES[k].flavors.map((f, i) => i).filter((i) => MG.flavored(k, i).def >= 120);
    const second = r.pick(['gaming', 'fitness', 'launch', 'epic', 'suspense', 'food', 'upbeat']), list = [['action'], [second, r.pick(fast(second))]];
    pool.splice(pool.indexOf(second), 1);
    while (list.length < 6) list.push(pool.splice(r.int(0, pool.length - 1), 1));
    today = list.map((x) => [r.float(), x]).sort((a, b) => a[0] - b[0]).map(([, [style, which]]) => {
      const flavor = which != null ? which : r.int(0, MG.STYLES[style].flavors.length - 1), [lo, hi] = MG.flavored(style, flavor).bpm;
      return M.track({ style, flavor, seed: r.int(100000, 999999), bpm: r.int(which != null ? Math.max(lo, 118) : lo, hi), energy: M.clamp(M.energyOf(style, flavor) + r.pick([0, 0, 1]), 1, 10), duration: r.pick([60, 75, 90, 120]) });
    });
    return today;
  }
  function drawTiles() {
    const [, kind, get] = TABS[tab];
    $('.seg', el).innerHTML = Object.entries(TABS).map(([k, [label]]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${label}</button>`).join('');
    $('.tiles', el).innerHTML = get().map(([name, style, flavor]) => { const t = M.catalogue().find((x) => x.settings.style === style && x.settings.flavor === flavor); return `<button data-k="${kind}" data-v="${esc(name)}"><span class="mini">${MG.cover.art(t.art)}</span><span>${name.split(' / ').map((x, i, all) => `<i>${esc(x)}${i < all.length - 1 ? ' /' : ''}</i>`).join(' ')}</span></button>`; }).join('');
  }

  // ------------------------------------------------------------------ the list
  const chosen = () => KINDS.flatMap(([k]) => S[k].map((v) => [k, v]));
  /** A search that means a sound effect, or that finds no music but is the name of one: the words for the Effects page. */
  function heard(q, n) {
    const asks = /\b(sfx|fx|(sound )?effects?)\b/i.test(q), bare = q.replace(/\b(sfx|fx|sound effects?|effects?)\b/gi, ' ').replace(/\s+/g, ' ').trim(), r = bare && MG.effects.find(bare); if (!r || !r.list.length) return asks && !bare ? 'boom' : '';
    const name = MG.fx.KINDS[r.list[0]].name.toLowerCase().split(' '), one = bare.toLowerCase().split(' ').some((w) => w.length > 3 && name.some((x) => x === w || x + 's' === w));
    return asks || (one && (!n || bare.split(' ').length === 1)) ? bare : '';
  }
  function drawHead() {
    const picks = chosen(), d = asked && asked.d, like = asked && asked.like;
    $('.home', el).hidden = !isHome();
    $('.found', el).hidden = isHome();
    if (!isHome()) {
      const n = results.length, count = n ? `${n} ${n === 1 ? 'track' : 'tracks'}` : 'No tracks', said = d ? d.said : [], list = (a) => a.join(', ').replace(/, ([^,]*)$/, ' and $1');
      $('.found h1', el).textContent = like ? `Similar to ${like.name}` : S.q || picks.length !== 1 ? count : picks[0][1];
      $('.found p', el).hidden = !like && !S.q && picks.length !== 1;
      $('.found p', el).textContent = like ? 'Closest first, in different styles' : S.q ? (said.length ? `Read as ${list(said)}. Best match first` : n ? 'Best match first' : 'Nothing by that name yet') : count;
      const sound = S.q && !like && heard(S.q, n); $('.found .to-fx', el).hidden = !sound; if (sound) { $('.found .to-fx a', el).href = '#/effects?q=' + encodeURIComponent(sound); $('.found .to-fx a', el).textContent = `“${sound}” under Effects`; }
      $('.chips', el).innerHTML = (picks.length > 1 || S.q || like ? picks.map(([k, v]) => `<button data-k="${k}" data-v="${esc(v)}" title="Remove">${esc(v)}${icon('close')}</button>`).join('') + (picks.length > 1 ? '<button class="all" data-none>Clear all</button>' : '') : '');
      $('[data-new]', el).hidden = !S.q || !d || !(d.styles || d.said.length);
    }
    $('.filters .left', el).innerHTML = KINDS.map(([k, label]) => `<button class="fb${S[k].length ? ' on' : ''}" data-f="${k}" aria-haspopup="true">${label}${S[k].length ? `<b>${S[k].length}</b>` : ''}${icon('down')}</button>`).join('');
    $('.filters .fit', el).innerHTML = `${icon('clock')}<span>Fit to</span> <b>${S.fit ? M.fmt(S.fit) : asked && asked.d && asked.d.duration ? M.fmt(asked.d.duration) : 'own length'}</b>${icon('down')}`;
    $('.filters .fit', el).classList.toggle('on', !!length());
    $('.filters .srt', el).innerHTML = `${icon('sort')}<span>${S.q && S.sort === 'mix' ? 'Best match' : SORTS[S.sort]}</span>`;
    const q = $('#q'); if (document.activeElement !== q) q.value = S.q;
    $('.find [data-clear]', el).hidden = !q.value;
  }
  let job = 0;
  /** Draws the visible part. With "Fit to", each track is rewritten to that length, a few at a time. */
  async function drawList(add) {
    const mine = ++job, n = length(), want = results.slice(0, shown), from = add ? list.tracks.length : 0;
    $('.none', el).hidden = !!results.length;
    $('.end', el).hidden = !results.length || shown < results.length;
    if (!n) { list.show(want, add); return; }
    const out = add ? list.tracks.slice() : [];
    for (let i = from; i < want.length; i += 6) {
      for (const t of want.slice(i, i + 6)) out.push(M.fitted(t, n));
      list.show(out.slice(), i > from || add);
      await new Promise((r) => setTimeout(r));
      if (mine !== job) return;
    }
    if (from >= want.length && !add) list.show([]);
  }
  function show(to) {
    const first = key === null;
    if (to.key === key) return;
    key = to.key; S = read(to.query);
    if (first) { shown = Math.max(PAGE, M.store.get(HOME, {}).shown || 0); } else if (!pagedFor(to.key)) shown = PAGE;
    results = find();
    drawHead(); drawList();
    if (redraw) redraw();
  }
  const paged = new Map(), pagedFor = (k) => { const n = paged.get(k); if (n) shown = n; return !!n; };
  const more = () => { if (shown >= results.length) return; shown += PAGE; paged.set(key, shown); M.soon('home', () => M.store.set(HOME, { tab, shown })); drawList(true); };

  // ------------------------------------------------------------------ filters
  function options(kind) {
    const get = KINDS.find((x) => x[0] === kind)[2], n = {};
    for (const t of all()) if (kind === 'inst' ? fits(t) : fits(t, kind)) for (const v of get(t)) n[v] = (n[v] || 0) + 1;
    const names = kind === 'speed' ? Object.keys(SPEED) : kind === 'start' ? Object.values(STARTS) : kind === 'shape' ? Object.values(C.SHAPES) : kind === 'key' ? ['Any major', 'Any minor', ...MG.T.NOTE_NAMES] : kind === 'use' ? MG.STYLE_ORDER.map((k) => MG.STYLES[k].name) : [...new Set(all().flatMap(get))];
    const rows = names.map((v) => [v, n[v] || 0]);
    return ['genre', 'mood', 'inst'].includes(kind) ? rows.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) : rows;
  }
  let redraw = null; // set while a filter menu is open
  function openFilter(b, kind) {
    const label = KINDS.find((x) => x[0] === kind)[1], long = ['genre', 'mood', 'inst', 'use'].includes(kind);
    const draw = (find = '') => options(kind).filter(([v]) => v.toLowerCase().includes(find)).map(([v, n]) => `<button role="checkbox" aria-checked="${S[kind].includes(v)}" data-v="${esc(v)}"${n || S[kind].includes(v) ? '' : ' disabled'}>${kind === 'shape' ? MG.shapeIcon(M.SHAPE_IDS.find((s) => C.SHAPES[s] === v)) : '<i class="box"></i>'}<span>${esc(v)}${kind === 'speed' ? `<small>${SPEED_SAY[v]}</small>` : ''}</span><small>${n}</small></button>`).join('') || '<p class="none">No match</p>';
    const p = ui.popover(b, `${long && options(kind).length > 24 ? `<input class="field" placeholder="Find ${label.toLowerCase()}" aria-label="Find ${label.toLowerCase()}">` : ''}<div class="opts${long ? ' two' : ''}">${draw()}</div>`, { cls: 'filter', label, onClose: () => { redraw = null; } });
    if (!p) return;
    const box = $('.opts', p.el), field = $('input', p.el), words = () => (field ? field.value.trim().toLowerCase() : '');
    // several boxes can be ticked in a row: the menu follows its button and keeps its place
    redraw = () => {
      const top = box.scrollTop, at = document.activeElement && document.activeElement.dataset.v;
      box.innerHTML = draw(words()); box.scrollTop = top;
      const same = at && $$('[data-v]', box).find((x) => x.dataset.v === at); if (same) same.focus({ preventScroll: true });
      p.move($(`[data-f=${kind}]`, el));
    };
    if (field) field.addEventListener('input', () => { box.innerHTML = draw(words()); });
    box.addEventListener('click', (e) => {
      const o = e.target.closest('[data-v]'); if (!o) return;
      const v = o.dataset.v, top = Math.min(el.scrollTop, stuckAt());
      set({ [kind]: S[kind].includes(v) ? S[kind].filter((x) => x !== v) : S[kind].concat(v) }, { quiet: !isHome(), stay: true, keep: !isHome() });
      if (!isHome()) el.scrollTop = Math.min(top, stuckAt());
      p.move($(`[data-f=${kind}]`, el));
    });
  }
  /** How far the page can scroll before the filters stick to the top. */
  const stuckAt = () => $('.rows', el).getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - $('.filters', el).offsetHeight - 4;
  function openFit(b) {
    const now = length(), p = ui.popover(b, `<p class="hint">Every track is rewritten to end properly at this length.</p><div class="grid3"><button data-s="0" aria-pressed="${!now}">Own length</button>${LENGTHS.map((s) => `<button data-s="${s}" aria-pressed="${s === now}">${M.fmt(s)}</button>`).join('')}</div><form class="line"><input class="field" placeholder="or type, like 1:12" aria-label="Another length" value="${now && !LENGTHS.includes(now) ? M.fmtLen(now, 30) : ''}"><button class="btn">Set</button></form>`, { cls: 'fitp', label: 'Fit to a length', end: true });
    if (!p) return;
    const use = (s) => { ui.closePop(true); if (!s && asked && asked.d && asked.d.duration) set({ fit: 0, q: S.q.replace(/\d+(:\d+)?\s*-?\s*(minutes?|mins?|seconds?|secs?|s)?\b/i, ' ').replace(/\s+/g, ' ').trim() }, { keep: true }); else set({ fit: s }, { keep: true }); };
    p.el.addEventListener('click', (e) => { const x = e.target.closest('[data-s]'); if (x) use(+x.dataset.s); });
    $('form', p.el).addEventListener('submit', (e) => { e.preventDefault(); const s = M.parseTime($('input', p.el).value, 30); if (s >= M.MIN && s <= M.MAX) use(M.fitLength(s, 30)); else ui.toast('Type a length from 0:10 to 5:00, like 1:12'); });
  }

  // ------------------------------------------------------------------ brand-new tracks that match
  let busy = false;
  async function composeMore() {
    if (busy) return;
    busy = true;
    const btn = $('[data-more]', el), words = btn.innerHTML; btn.disabled = true; btn.textContent = 'Composing…';
    const pool = results.filter((t) => !S.q || !asked || results.indexOf(t) < 40).slice(0, 80).map((t) => [t.settings.style, t.settings.flavor]);
    const styles = pool.length ? pool : MG.STYLE_ORDER.flatMap((s) => MG.STYLES[s].flavors.map((f, i) => [s, i])), keys = S.key.filter((k) => MG.T.NOTE_NAMES.includes(k)), shapes = M.SHAPE_IDS.filter((s) => S.shape.includes(C.SHAPES[s])), starts = M.START_IDS.filter((s) => S.start.includes(STARTS[s])), said = (asked && asked.d) || {}, made = [];
    for (let n = 0; n < 60 && made.length < 6; n++) {
      const [style, flavor] = M.any(styles), [lo, hi] = MG.flavored(style, flavor).bpm;
      let bpm = M.pickBpm(style, flavor);
      if (S.speed.length) { const [a, b] = SPEED[M.any(S.speed)], x = Math.max(a, lo), y = Math.min(b, hi); if (x > y) continue; bpm = x + Math.floor(Math.random() * (y - x + 1)); }
      const t = M.track({ style, flavor, seed: M.randSeed(), bpm, energy: M.clamp(M.energyOf(style, flavor) + M.any([-1, 0, 0, 1]), 1, 10), duration: M.any([60, 90, 120]), key: keys.length ? MG.T.NOTE_NAMES.indexOf(M.any(keys)) : null, shape: shapes.length ? M.any(shapes) : said.shape || null, start: starts.length ? M.any(starts) : said.start || null, lead: said.lead || null });
      if (fits(t)) { t.fresh = true; made.push(t); }
      if (n % 2) await new Promise((r) => setTimeout(r));
    }
    busy = false; btn.disabled = false; btn.innerHTML = words;
    if (!made.length) { ui.toast('No luck with this mix of filters. Remove one and try again.'); return; }
    if (S.q) made.forEach((t) => { t.words = text(t) + ' ' + S.q.toLowerCase(); });
    fresh = made.concat(fresh).slice(0, 60);
    M.visit.set(FRESH, fresh.map((t) => Object.assign(M.slim(t), { q: t.words && S.q ? S.q : undefined })));
    results = made.concat(find().filter((t) => !made.includes(t)));
    drawHead(); drawList();
    $('.filters', el).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    ui.toast(`${made.length} new ${made.length === 1 ? 'track' : 'tracks'} written. Save the ones you like.`);
  }

  // ------------------------------------------------------------------ setting up
  const IDEAS = ['fast action for a chase scene', 'calm piano for a wedding, 1 minute', 'tense podcast trailer, 1:30', 'happy ukulele for cooking', 'afrobeats, starts with drums', 'lo-fi for studying, no melody'];
  function init(box) {
    el = box;
    tab = TABS[M.store.get(HOME, {}).tab] ? M.store.get(HOME, {}).tab : 'video';
    M.lend(FRESH); fresh = M.visit.get(FRESH, []).map((o) => { const t = M.revive(o); if (t) { t.fresh = true; if (o.q) t.words = text(t) + ' ' + o.q.toLowerCase(); } return t; }).filter(Boolean);
    el.innerHTML = `<div class="wrap">
      <form class="find" role="search">${icon('search')}<input id="q" type="text" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="Search, or describe your video" aria-label="Search, or describe your video"><button type="button" class="ib" data-clear aria-label="Clear search" hidden>${icon('close')}</button></form>
      <div class="home">
        <p class="ideas"><span>Try</span>${IDEAS.map((x) => `<button data-idea>${esc(x)}</button>`).join('')}</p>
        <section class="today"><div class="sec-h"><h2>Written today</h2><p>Six new tracks every day</p></div><div class="shelf"></div></section>
        <section class="browse"><div class="sec-h"><h2>Browse by</h2><div class="seg" role="tablist"></div></div><div class="tiles"></div></section>
      </div>
      <div class="found" hidden><div><button class="back" data-back>${icon('left')}Discover</button><h1></h1><p></p><p class="to-fx" hidden>Looking for the sound itself? See <a href="#/effects"></a></p></div><button class="btn main" data-new>${icon('create')}Compose one for this</button></div>
      <div class="chips"></div>
      <div class="filters"><div class="left"></div><div class="right"><button class="fb fit" aria-haspopup="true"></button><button class="fb srt" aria-haspopup="true" aria-label="Sort"></button><button class="btn" data-more title="Write 6 new tracks that match">${icon('plus')}<span>6 new<i> tracks</i></span></button></div></div>
      <ol class="rows"></ol>
      <div class="none" hidden><p>No track matches all of that. Remove a filter, or let the studio write one.</p></div>
      <div class="end"><button class="btn" data-more2>${icon('plus')}Write 6 more like these</button></div><div class="sentinel"></div></div>`;
    list = MG.rows.mount($('.rows', el), { onTag: (k, v) => ui.go(`discover?${k}=${encodeURIComponent(v)}`, { top: true }) });
    $('.shelf', el).innerHTML = '<span class="sleeve"><span class="slv"></span><span class="slv-t">&nbsp;</span></span>'.repeat(6); // holds their place
    setTimeout(() => { $('.shelf', el).innerHTML = todays().map(sleeve).join(''); markToday(); });
    drawTiles();
    let t = 0;
    const q = $('#q'), search = () => { clearTimeout(t); const v = q.value.trim(), code = M.parseCode(v); if (code) { q.value = S.q; location.hash = '#' + v.replace(/^.*#/, ''); } else if (v !== S.q) set({ q: v, like: '' }); }; // a pasted track link opens that track
    q.addEventListener('input', () => { $('.find [data-clear]', el).hidden = !q.value; clearTimeout(t); t = setTimeout(search, 260); });
    $('.find', el).addEventListener('submit', (e) => { e.preventDefault(); search(); if (M.TOUCH) q.blur(); });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.closest('.rows')) return;
      const d = b.dataset;
      if ('back' in d) ui.go('discover'); else if ('clear' in d) { q.value = ''; set({ q: '', like: '' }); q.focus(); } else if ('idea' in d) { q.value = b.textContent; set({ q: b.textContent }); } else if (d.tab) { tab = d.tab; M.store.set(HOME, { tab, shown }); drawTiles(); } else if (b.closest('.tiles')) set({ [d.k]: [d.v] }); else if ('none' in d) set(Object.fromEntries(KINDS.map(([k]) => [k, []]))); else if (b.closest('.chips')) set({ [d.k]: S[d.k].filter((x) => x !== d.v) });
      else if (d.f) openFilter(b, d.f); else if (b.matches('.fit')) openFit(b); else if (b.matches('.srt')) ui.menu(b, Object.entries(SORTS).map(([k, label]) => ({ label: k === 'mix' && S.q ? 'Best match' : label, on: k === S.sort, act: () => set({ sort: k }, { keep: true }) })), { label: 'Sort', end: true });
      else if ('more' in d || 'more2' in d) composeMore(); else if ('new' in d) MG.studio.describe(S.q); else if (b.matches('.sleeve')) now.toggle(todays()[+d.i], { queue: todays() });
    });
    new IntersectionObserver((x) => { if (x[0].isIntersecting && !el.hidden) more(); }, { root: el, rootMargin: '600px' }).observe($('.sentinel', el));
    let hot = 0;
    $('.shelf', el).addEventListener('pointerover', (e) => { const s = e.target.closest('.sleeve[data-i]'); clearTimeout(hot); if (s && e.pointerType === 'mouse') hot = setTimeout(() => now.warm(todays()[+s.dataset.i]), 110); });
    const markToday = () => $$('.sleeve[data-id]', el).forEach((s) => { const on = now.is(s.dataset.id), st = !on ? 'play' : now.player.waiting ? 'wait' : now.player.playing ? 'on' : 'play', ov = $('.ov', s); s.classList.toggle('now', on); if (ov.dataset.s !== st) { ov.dataset.s = st; ov.innerHTML = st === 'wait' ? '<span class="spin"></span>' : st === 'on' ? icon('pause') : icon('play'); } });
    now.on('track', markToday); now.on('state', markToday); now.on('tape', markToday);
  }

  MG.discover = { title: 'Discover', init, show };
})();
