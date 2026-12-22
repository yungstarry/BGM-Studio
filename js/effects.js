/* Effects: every sound effect as a pad to press. The list shows the first version of each; "New version" makes another one of
   more than 46,000, and the controls shape it. What was chosen, changed and saved is remembered. The list, the search, the
   drawings and the controls are also used by the Effects tab of a song (fx-panel.js). */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, FX = MG.fx, desk = MG.desk, stage = MG.stage, now = MG.now, ui = MG.ui, { esc, $, $$ } = ui, { icon } = MG, { KINDS, FAMILIES, KNOBS } = FX, { facts } = MG.fxSong;
  const KEY = 'bgm.fx.v1', FIRST = 1;
  /** Headings within a long group: the effect each one starts at. */
  const PARTS = { words: { wleft: 'Coming and going', wpop: 'Landing on the spot', wletters: 'Letters and words', wunder: 'Pens, light and paper' }, zoom: { zpunch: 'Punchy', zslow: 'Slow' }, steel: { mriser: 'Metal rising', mcable: 'Struck, bent and torn' } };
  const SAY = {
    boom: 'For titles, cuts and reveals', bass: 'Clean and tight, felt more than heard', whoosh: 'For transitions and fast moves', words: 'For text that moves: each one sounds the way the word goes', zoom: 'Punchy ones that land, slow ones that pull you in', riser: 'They build up to the moment that matters', steel: 'Risers, scrapes, cables, blades and heavy doors', grain: 'Sounds cut into splinters and put together anew', fall: 'For endings, fails and sudden silence', hit: 'Brass, strings and drums in one blow', glitch: 'Screens, errors and bad signals',
    ui: 'For buttons, menus and pop-ups', life: 'Things everyone recognizes', fun: 'Cartoon and comedy', game: 'Lasers, coins and other worlds', horror: 'Creaks, breath and bad news', nature: 'Weather and wildlife', room: 'What silence sounds like somewhere',
  };

  // ------------------------------------------------------------------ drawing: the lows in the middle, everything above them around it
  const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
  /** Three lists of heights (lows, middle, highs), from a finished sound or from the picture of the first version. */
  const heights = (k, x) => (x ? [...x.look].map((d) => [...d].map(Math.sqrt)) : MG.fxLooks[k][0].split(' ').map((t) => [...t].map((c) => B36.indexOf(c) / 35)));
  /** A sound as a picture. cols: how many bars. */
  function wave(k, x, cols = 48) {
    let h = heights(k, x); const n = h[0].length;
    if (n > cols) h = h.map((d) => Array.from({ length: cols }, (_, i) => Math.max(...d.slice(Math.floor((i * n) / cols), Math.max(Math.floor((i * n) / cols) + 1, Math.floor(((i + 1) * n) / cols))))));
    const c = h[0].length, sum = h[0].map((v, i) => [v, v + h[1][i] * 0.8, v + h[1][i] * 0.8 + h[2][i] * 0.55]), top = Math.max(0.01, ...sum.map((s) => s[2]));
    const path = (j) => sum.map((s, i) => { const y = (s[j] / top) * 19; return y < 0.4 ? (j === 2 ? `M${i * 4 + 2} 19.5v1` : '') : `M${i * 4 + 2} ${(20 - y).toFixed(1)}v${(2 * y).toFixed(1)}`; }).join('');
    return `<svg class="fxw" viewBox="0 0 ${c * 4} 40" preserveAspectRatio="none" aria-hidden="true"><path class="h" d="${path(2)}"/><path class="m" d="${path(1)}"/><path class="l" d="${path(0)}"/></svg>`;
  }

  // ------------------------------------------------------------------ finding one by what it is called or what it is for
  const FILLER = new Set('a an the for and with of to in on my some sound sounds effect effects sfx fx noise please like video'.split(' '));
  // words that say how it should be, not what it is
  const HOW = { big: { bass: 7, space: 7 }, huge: { bass: 8, space: 8 }, massive: { bass: 8, space: 8 }, heavy: { bass: 8 }, bassy: { bass: 8 }, small: { space: 3, bass: 3 }, dark: { tone: 2 }, bright: { tone: 8 }, dull: { tone: 2 }, dry: { space: 1 }, echo: { space: 9 }, distorted: { grit: 9 }, dirty: { grit: 8 }, clean: { grit: 2 }, low: { pitch: -5 }, high: { pitch: 5 }, hard: { punch: 8 }, punchy: { punch: 8 }, soft: { punch: 2, tone: 3 }, short: { n: 0.4 }, quick: { n: 0.4 }, long: { n: 2.2 }, slow: { n: 1.8 } };
  const text = {};
  for (const f of FAMILIES) for (const k of f.kinds) { const x = KINDS[k], w = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' '); text[k] = { name: w(x.name), say: w(x.say), words: w(x.words), family: w(f.name) }; }
  const near = (list, w) => { const s = w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w; return list.some((x) => x === w || x === s) ? 1 : w.length > 2 && list.some((x) => x.startsWith(s) || (x.length > 3 && s.startsWith(x))) ? 0.7 : 0; };
  const hits = (k, w) => { const t = text[k]; return Math.max(near(t.name, w) * 5, near(t.words, w) * 3, near(t.family, w) * 2.5, near(t.say, w) * 1.5) + (k === w ? 0.5 : 0); }; // “glass” is first of all glass breaking
  /** {list: kinds, best first; said: the words that describe how it should be} */
  function find(q) {
    const words = q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w && !FILLER.has(w)), all = FAMILIES.flatMap((f) => f.kinds);
    const said = words.filter((w) => HOW[w] && words.some((v) => v !== w && !HOW[v] && all.some((k) => hits(k, v)))), what = words.filter((w) => !said.includes(w));
    const score = (k) => { const l = what.map((w) => hits(k, w)), all = l.reduce((a, b) => a + b, 0), n = l.every(Boolean) ? all : all / 10; return n && n + said.reduce((a, w) => a + hits(k, w) * 0.9, 0) * (l.every(Boolean) ? 1 : 0.1); }; // “slow zoom”: first the ones that are slow by nature
    const ranked = all.map((k, i) => [score(k), i, k]).filter((x) => x[0]).sort((a, b) => b[0] - a[0] || a[1] - b[1]), whole = ranked.some((x) => x[0] >= 1.5);
    return { list: ranked.filter((x) => !whole || x[0] >= 1).map((x) => x[2]), said };
  }

  // ------------------------------------------------------------------ the controls of an effect
  const signed = (v, d) => (v === d ? 'Normal' : (v > d ? '+' : '−') + Math.abs(v - d));
  const DIAL = {
    bass: ['Bass', (v) => (v === 0 ? 'Off' : signed(v, 5))], punch: ['Punch', (v) => (v === 0 ? 'Off' : signed(v, 5))], tone: ['Tone', (v) => (v === 5 ? 'Normal' : v < 5 ? 'Darker ' + (5 - v) : 'Brighter ' + (v - 5))],
    pitch: ['Pitch', (v) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} ${Math.abs(v) === 1 ? 'semitone' : 'semitones'}` : 'Normal')], grit: ['Grit', (v) => (v === 0 ? 'Clean' : signed(v, 5))], space: ['Space', (v) => (v === 0 ? 'Dry' : signed(v, 5))],
  };
  const lenAt = (k, p) => { const [a, , b] = KINDS[k].sec; return Math.round(a * Math.pow(b / a, p / 100) * 100) / 100; }, lenTo = (k, n) => { const [a, , b] = KINDS[k].sec; return Math.round((Math.log(M.clamp(n, a, b) / a) / Math.log(b / a)) * 100); };
  const seconds = (n) => (n >= 60 ? M.fmt(n) : (n < 1 ? n.toFixed(2) : n.toFixed(1)) + ' s');
  let ids = 0;
  /** Sliders for whatever shapes this kind. c: {k, n, p}. skip: controls that stand somewhere else. */
  function dials(c, skip = []) {
    const kind = KINDS[c.k], uid = 'fxd' + ++ids, row = (id, label, more) => `<div class="ctl" data-dial="${id}"><div class="ctl-h"><label for="${uid}${id}">${label}</label><span class="v"></span><button class="auto" title="Back to how it was made" hidden>Reset</button></div><input type="range" id="${uid}${id}" ${more}></div>`;
    return kind.knobs.filter((k) => !skip.includes(k)).map((k) => row(k, DIAL[k][0], k === 'pitch' ? 'min="-12" max="12" step="1"' : 'min="0" max="10" step="1"')).join('') + (facts(c.k).long && !skip.includes('n') ? row('n', 'Length', 'min="0" max="100" step="1"') : '');
  }
  function paintDials(box, c) {
    $$('[data-dial]', box).forEach((d) => {
      const id = d.dataset.dial, r = $('input', d), base = id === 'n' ? null : KNOBS[id], v = id === 'n' ? c.n : c.p[id] == null ? base : c.p[id], at = id === 'n' ? lenTo(c.k, v || KINDS[c.k].sec[1]) : v;
      if (!r.matches(':active')) r.value = at;
      r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min)) * 100 + '%');
      const say = id === 'n' ? (v ? seconds(v) : 'Auto') : DIAL[id][1](v); $('.v', d).textContent = say; r.setAttribute('aria-valuetext', say); $('.auto', d).hidden = v === base;
    });
  }
  /** Listens to the sliders. get(): the effect; set(change, done): what was changed in it. */
  function bindDials(box, get, set) {
    const put = (d, v, done) => { const id = d.dataset.dial, c = get(); if (!c) return; if (id === 'n') set({ n: v }, done); else { const p = Object.assign({}, c.p); if (v == null || v === KNOBS[id]) delete p[id]; else p[id] = v; set({ p }, done); } paintDials(box, get()); };
    const on = (e, done) => { const d = e.target.closest('[data-dial]'); if (!d) return; const r = e.target; put(d, d.dataset.dial === 'n' ? lenAt(get().k, +r.value) : +r.value, done); };
    box.addEventListener('input', (e) => on(e, false)); box.addEventListener('change', (e) => on(e, true));
    box.addEventListener('click', (e) => { const b = e.target.closest('.auto'); if (b && b.closest('[data-dial]')) put(b.closest('[data-dial]'), null, true); });
    box.addEventListener('dblclick', (e) => { const d = e.target.matches('input[type=range]') && e.target.closest('[data-dial]'); if (d) put(d, null, true); });
  }

  // ------------------------------------------------------------------ what is chosen, changed and saved
  let S = { k: 'impact', made: {}, saved: [], phone: false, key: null, up: false, word: '' };
  const word = () => S.word || 'Your word';
  const keep = () => M.soon('effects', () => M.store.set(KEY, S));
  const okay = (c) => c && KINDS[c.k] && +c.s > 0;
  function restore() {
    const was = M.store.get(KEY, null); if (!was) return;
    if (KINDS[was.k]) S.k = was.k;
    for (const k in was.made || {}) if (KINDS[k]) { const c = one({ k, ...was.made[k] }); S.made[k] = { s: c.s, n: c.n, p: c.p, t: (was.made[k].t || []).filter((x) => x > 0).slice(-8) }; }
    S.saved = (was.saved || []).filter(okay).map((c) => Object.assign(one(c), { r: Number.isInteger(c.r) ? c.r : null, m: !!c.m }));
    S.phone = !!was.phone; S.up = !!was.up; S.word = String(was.word || '').slice(0, 24); S.key = was.key && Number.isInteger(was.key.r) ? was.key : null;
  }
  /** An effect with every value in range. */
  const one = (c) => { const x = MG.fxSong.clean([Object.assign({}, c, { t: 0 })])[0]; return { k: x.k, s: x.s, n: c.n > 0 && facts(c.k).long ? M.clamp(+c.n, KINDS[c.k].sec[0], KINDS[c.k].sec[2]) : null, p: x.p }; };
  const madeOf = (k) => S.made[k] || { s: FIRST, n: null, p: {}, t: [] };
  /** The effect of this kind as it stands: its version, and what the controls were set to. */
  const current = (k) => { const m = madeOf(k), c = { k, s: m.s, n: m.n, p: m.p }; if (S.key && facts(k).keyed) { c.root = S.key.r; c.minor = S.key.m; } return c; };
  const specOf = (c) => { const s = { k: c.k, s: c.s, n: c.n, p: c.p }; const r = c.root != null ? c.root : c.r; if (r != null) { s.root = r; s.minor = c.root != null ? c.minor : c.m; } return s; };
  function change(k, x) { const m = Object.assign({}, madeOf(k), x); delete S.made[k]; if (m.s !== FIRST || m.n || Object.keys(m.p).length || m.t.length > 1) S.made[k] = m; const all = Object.keys(S.made); if (all.length > 80) delete S.made[all[0]]; keep(); }
  const same = (a, b) => desk.keyOf(specOf(a)) === desk.keyOf(specOf(b));
  const savedAt = (c) => S.saved.findIndex((x) => same(x, c));
  const titleOf = (c) => KINDS[c.k].name;
  const fileOf = (c) => M.safeName(`${titleOf(c)} #${c.s}${Object.keys(c.p).length || c.n ? ' (edited)' : ''}`);

  // ------------------------------------------------------------------ the page
  let el, list, side, Q = { f: '', q: '' }, said = [], turn = 0, waitFor = '', shown = '';
  const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  /** The song effects would be added to: the one in Create, or else the one that is loaded. */
  const songNow = () => MG.studio.track || now.track;
  const pad = (c, i, own) => { const x = desk.peek(specOf(c)), k = KINDS[c.k], loop = k.loop; return `<div class="fx" data-k="${c.k}"${own ? ` data-own="${i}"` : ''}><button class="fx-b" aria-label="Play ${esc(k.name)}. ${esc(k.say)}">${wave(c.k, x)}<i class="fx-at"></i><b>${esc(k.name)}${own ? ` <em>#${c.s}</em>` : ''}</b><small>${esc(k.say.replace(/\. Loops$/, ''))}</small></button>${loop ? `<span class="fx-loop" title="It repeats without a seam">${icon('loop')}</span>` : ''}<button class="ib fx-d" data-dice tabindex="-1" aria-label="New version of ${esc(k.name)}" title="New version (V)">${icon('dice')}</button></div>`; };
  function drawList() {
    const f = Q.f, q = Q.q.trim(); said = [];
    $$('.fx-cats button', el).forEach((b) => b.setAttribute('aria-pressed', !q && b.dataset.f === f)); $('.fx-cats [data-f=saved] small', el).textContent = S.saved.length || '';
    if (q) {
      const r = find(q); said = r.said;
      list.innerHTML = r.list.length ? `<section class="fx-s"><div class="sec-h"><h2>${r.list.length} ${r.list.length === 1 ? 'effect' : 'effects'}</h2>${said.length ? '<p>Set up the way you describe it</p>' : ''}</div><div class="fx-g">${r.list.map((k) => pad(current(k), 0)).join('')}</div></section>` : `<div class="none big"><h2>Nothing by that name yet</h2><p>Try what it does, like “hit”, “rise” or “stop”, or where it happens, like “rain” or “phone”.</p><button class="btn" data-all>Show all effects</button></div>`;
    } else if (f === 'saved') {
      list.innerHTML = S.saved.length ? `<section class="fx-s"><div class="sec-h"><h2>Saved</h2><p>${S.saved.length} ${S.saved.length === 1 ? 'effect' : 'effects'}</p><button class="btn slim" data-dlall>${icon('download')}Download all</button></div><div class="fx-g">${S.saved.map((c, i) => pad(c, i, true)).join('')}</div></section>` : `<div class="none big"><h2>Nothing saved yet</h2><p>Press the heart next to an effect to keep that exact version here.</p><button class="btn" data-all>Show all effects</button></div>`;
    } else list.innerHTML = FAMILIES.filter((x) => !f || x.id === f).map((x) => `<section class="fx-s" id="fx-${x.id}"><div class="sec-h"><h2>${esc(x.name)}</h2><p>${SAY[x.id]}</p></div><div class="fx-g">${x.kinds.map((k) => ((PARTS[x.id] || {})[k] ? `<h3>${PARTS[x.id][k]}</h3>` : '') + pad(current(k), 0)).join('')}</div></section>`).join('');
    marks();
  }
  const padOf = (k) => $(`.fx[data-k="${k}"]:not([data-own])`, list);
  /** Shows which pad is chosen and which one is heard. */
  function marks() {
    const cur = current(S.k), at = Q.f === 'saved' && !Q.q ? savedAt(cur) : -1;
    $$('.fx', list).forEach((p) => { p.classList.toggle('on', p.dataset.own != null ? +p.dataset.own === at : p.dataset.k === S.k); p.classList.toggle('busy', waitFor === S.k && p.classList.contains('on')); });
  }
  function repad(k) { const p = padOf(k); if (!p) return; const c = current(k), x = desk.peek(specOf(c)), w = $('.fxw', p); if (x || c.s === FIRST) w.outerHTML = wave(k, x); }

  /** The chosen effect with its controls. all: draw the panel anew, for another kind. */
  function drawSide(all) {
    const c = current(S.k), kind = KINDS[c.k], x = desk.peek(specOf(c)), f = facts(c.k), song = songNow(), t = madeOf(c.k).t;
    if (all || shown !== c.k) {
      shown = c.k;
      side.innerHTML = `<div class="fxp-h"><div><h2>${esc(kind.name)}</h2><p>${esc(kind.say)}</p></div><button class="ib" data-a="heart"></button><button class="ib fxp-up" data-a="up" aria-label="Controls" aria-expanded="false">${icon('edit')}</button></div>
        ${stage.html(kind, word())}
        <button class="fxp-w" data-a="play" aria-label="Play"><span class="w0"></span><span class="w1"></span><i class="fx-at"></i></button>
        <div class="fxp-r"><button class="playb" data-a="play" aria-label="Play"></button><button class="btn" data-a="new" title="The same effect, made differently (V)">${icon('dice')}New version</button><span class="fxp-t"></span></div>
        <div class="fxp-b"><div class="fxp-v" role="group" aria-label="Versions you tried" hidden></div>
          <div class="fxp-k">${dials(c)}</div>
          ${kind.move ? '<label class="ctl fxp-key"><span class="lab">Word shown</span><input class="field fxp-word" maxlength="24" placeholder="Your word" autocomplete="off" spellcheck="false"></label>' : ''}
          ${f.keyed ? '<label class="ctl fxp-key"><span class="lab">Key</span><select class="field"></select></label>' : ''}
          <label class="check"><input type="checkbox" class="fxp-ph"><i></i><span>Hear it on a phone speaker<small>Only for listening. Downloads stay full</small></span></label></div>
        <div class="fxp-f">${MG.host ? `<button class="btn main" data-a="put" title="Its key moment lands exactly on the playhead">${icon('timeline')}<span>Put at the playhead</span></button>` : ''}<button class="btn${MG.host ? '' : ' main'}" data-a="add">${icon('plus')}<span></span></button><button class="btn" data-a="files" aria-label="Download" title="Download">${icon('download')}</button></div>`;
      side.classList.toggle('moves', !!kind.move); if (kind.move) $('.fxp-word', side).value = S.word;
    }
    for (const w of ['.w0', '.w1']) $(w, side).innerHTML = wave(c.k, x, 96);
    $('.fxp-t', side).innerHTML = `<b>#${c.s}</b>${x ? ' ' + seconds(x.sec) : ''}${kind.loop ? ' · loops' : ''}`;
    const h = $('[data-a=heart]', side), saved = savedAt(c) >= 0; h.innerHTML = icon(saved ? 'hearted' : 'heart'); h.setAttribute('aria-pressed', saved); h.setAttribute('aria-label', saved ? 'Remove from your saved effects' : 'Save this version'); h.title = saved ? 'Saved' : 'Save this version';
    const v = $('.fxp-v', side); v.hidden = t.length < 2; v.innerHTML = t.length < 2 ? '' : '<span>Tried</span>' + t.map((s) => `<button data-s="${s}" aria-pressed="${s === c.s}">#${s}</button>`).join('') + '<button class="x" data-a="clear" title="Forget the others and keep the one you’re on">Clear</button>';
    paintDials(side, c);
    const key = $('.fxp-key select', side);
    if (key) { const song2 = song && MG.T.NOTE_NAMES.indexOf(song.key), opt = (r, m, l) => `<option value="${r}${m ? 'm' : ''}"${S.key && S.key.r === r && S.key.m === m ? ' selected' : ''}>${l}</option>`; key.innerHTML = '<option value="">Any</option>' + (song2 >= 0 && song ? `<optgroup label="Like your song">${opt(song2, !!song.minor, song.keyName)}</optgroup>` : '') + `<optgroup label="Other keys">${NOTES.map((n, r) => opt(r, false, n + ' major') + opt(r, true, n + ' minor')).join('')}</optgroup>`; }
    $('.fxp-ph', side).checked = S.phone; $('[data-a=up]', side).setAttribute('aria-expanded', S.up); el.classList.toggle('up', S.up);
    const add = $('[data-a=add]', side); add.disabled = !song; $('span', add).textContent = song ? `Add to ${song.name}` : 'Add to a song'; add.title = song ? (MG.host ? `Add to ${song.name}, in Create` : 'Puts it on your song in Create') : 'Make a song first, or play one'; if (MG.host) add.setAttribute('aria-label', add.title);
    state();
  }
  function state() {
    const p = desk.now(), mine = p && p.key === 'page', b = $('.fxp-r .playb', side); if (!b) return;
    const wait = waitFor === S.k, html = wait ? '<span class="spin"></span>' : icon(mine ? 'stop' : 'play'), say = mine ? 'stop' : wait ? 'wait' : 'play';
    if (b.dataset.say !== say) { b.dataset.say = say; b.innerHTML = html; b.setAttribute('aria-label', mine ? 'Stop' : 'Play'); }
    marks(); ui.poke();
  }
  function frame() {
    if (!el || el.hidden) return;
    const p = desk.now(), mine = p && p.key === 'page', at = mine ? p.p * 100 + '%' : '0%';
    side.style.setProperty('--at', at); side.classList.toggle('play', !!mine);
    const screen = $('.fxp-m', side); if (screen) { if (mine) stage.show(screen, word(), p.x, p.p * p.x.sec); else stage.rest(screen, word()); }
    $$('.fx', list).forEach((x) => { const on = mine && x.classList.contains('on'); if (on || x.classList.contains('play')) { x.classList.toggle('play', !!on); x.style.setProperty('--at', at); } });
    if (mine) ui.poke();
  }

  /** Makes the chosen effect if need be, and plays it. */
  async function hear(k = S.k) {
    const other = k !== S.k, me = ++turn; now.player.unlock();
    S.k = k; keep();
    if (now.player.playing) now.player.pause();
    const spec = specOf(current(k)); waitFor = desk.peek(spec) ? '' : k;
    if (other) drawSide(true); state();
    try {
      const x = await desk.get(spec); if (me !== turn) return;
      waitFor = ''; if (x) { desk.play(x, { phone: S.phone, key: 'page' }); repad(k); drawSide(); }
    } catch (e) { if (me !== turn) return; waitFor = ''; state(); console.error(e); ui.toast(navigator.onLine === false ? 'You’re offline, and the recordings for this effect aren’t on this device yet.' : 'That effect could not be made. Check your connection and try again.'); }
  }
  const quiet = () => { turn++; waitFor = ''; desk.stop(); state(); };
  const press = (k) => { const p = desk.now(); if (k === S.k && ((p && p.key === 'page') || waitFor === k)) quiet(); else hear(k); };
  function fresh(k = S.k) {
    const m = madeOf(k), s = 1 + Math.floor(Math.random() * 46654), t = (m.t.length ? m.t : [m.s]).filter((x) => x !== s).concat(s).slice(-8);
    change(k, { s, t }); if (shown === k) drawSide(); hear(k);
  }
  /** Empties the list of versions that were tried. The one that is chosen stays. */
  function clear() {
    const k = S.k, t = madeOf(k).t; change(k, { t: [] }); drawSide();
    ui.toast('Cleared the versions you tried', { act: { label: 'Undo', fn: () => { change(k, { t: t.concat(madeOf(k).t.filter((s) => !t.includes(s))).slice(-8) }); if (shown === k) drawSide(); } } });
  }
  /** What the search words ask for, on the pad that was pressed: only where nothing was set by hand. */
  function asked(k) {
    const how = Object.assign({}, ...said.filter((w) => !hits(k, w)).map((w) => HOW[w])); if (!Object.keys(how).length || S.made[k]) return; // what it is anyway needs no setting
    const kind = KINDS[k], p = {}; let n = null;
    for (const id in how) if (id === 'n') { if (facts(k).long) n = M.clamp(kind.sec[1] * how.n, kind.sec[0], kind.sec[2]); } else if (kind.knobs.includes(id)) p[id] = how[id];
    if (n || Object.keys(p).length) change(k, { n, p });
  }
  function save() {
    const c = current(S.k), i = savedAt(c);
    if (i >= 0) { const was = S.saved.splice(i, 1)[0]; ui.toast('Removed from your saved effects', { act: { label: 'Undo', fn: () => { S.saved.splice(i, 0, was); keep(); drawSide(); if (Q.f === 'saved') drawList(); count(); } } }); } else { S.saved.unshift(Object.assign(one(c), { r: c.root == null ? null : c.root, m: !!c.minor })); if (S.saved.length > 300) S.saved.pop(); ui.toast('Saved. It’s under Saved, at the top of this page'); }
    keep(); drawSide(); count(); if (Q.f === 'saved' && !Q.q) drawList();
  }
  const count = () => { $('.fx-cats [data-f=saved] small', el).textContent = S.saved.length || ''; };
  async function file(kind, c = current(S.k)) {
    const x = await desk.get(specOf(c)); return { name: fileOf(c) + (kind === 'studio' ? ' 24-bit 48k' : '') + '.wav', blob: await (kind === 'studio' ? MG.encodeStudioWav(x.buf) : MG.encodeWav(x.buf)) };
  }
  async function download(kind, toApp) {
    try { const f = await file(kind); if (toApp) await ui.share([f], titleOf(current(S.k))); else ui.toast(`Saved to ${await M.saveFiles([f])}`); } catch (e) { if (e.name !== 'AbortError') { console.error(e); ui.toast('That didn’t work. Check your connection and try again.'); } }
  }
  /** For another program: the finished file, and where in it the key moment is. */
  const forHost = () => { const c = current(S.k), k = KINDS[c.k]; quiet(); return { name: titleOf(c), make: async () => { const x = await desk.get(specOf(c)); return { file: await file('studio', c), lead: k.loop ? 0 : x.lead || 0 }; } }; };
  async function downloadAll() {
    const m = ui.toast(`Making 1 of ${S.saved.length}`, { stay: true });
    try { const out = [], names = new Set(); for (const [i, c] of S.saved.entries()) { m.set(`Making ${i + 1} of ${S.saved.length}`, i / S.saved.length); const f = await file('wav', c); if (names.has(f.name)) f.name = f.name.replace('.wav', ` ${i + 1}.wav`); names.add(f.name); out.push(f); } const where = await M.saveFiles(out); m.done(`${out.length} ${out.length === 1 ? 'file' : 'files'} saved to ${where}`); } catch (e) { if (e.name !== 'AbortError') console.error(e); m.done('That didn’t work. Check your connection and try again.'); }
  }
  /** Puts the chosen effect on the song in Create. */
  function add() { const song = songNow(); if (!song) return; const { k, s, n, p } = current(S.k); quiet(); MG.studio.addFx(song, { k, s, n, p }); }

  /** Asks which effect, in a window. o: {title, say, ok, song (for its key), at (second), k (the one that is there), pick(effect)} */
  function pick(o) {
    const d = ui.dialog(`<div class="pk-h"><div><h2>${esc(o.title)}</h2><p>${esc(o.say)}</p></div><input class="field" type="search" placeholder="Find an effect" aria-label="Find an effect" autocomplete="off" spellcheck="false"></div><div class="fx-cats"><button data-f="">All</button><button data-f="saved">${icon('heart')}Saved<small></small></button>${FAMILIES.map((f) => `<button data-f="${f.id}">${esc(f.name)}</button>`).join('')}</div><div class="fxk-g"></div><div class="fxk-f"><p></p><button class="btn" data-dice disabled>${icon('dice')}New version</button><button class="btn main" data-ok disabled>${esc(o.ok)}</button></div>`, { cls: 'picker fxk', onClose: () => { off = true; ui.painters.delete(tick); if (desk.now() && desk.now().key === 'pick') desk.stop(); } });
    let f = '', c = null, off = false, me = 0, kept = pick.f || ''; const box = $('.fxk-g', d), field = $('.field', d);
    const spec = (x) => MG.fxSong.specOf(Object.assign({ t: o.at }, x), o.song);
    const draw = () => {
      const q = field.value.trim(); $$('.fx-cats button', d).forEach((b) => b.setAttribute('aria-pressed', !q && b.dataset.f === f)); $('.fx-cats small', d).textContent = S.saved.length || '';
      const l = q ? find(q).list.map((k) => one(current(k))) : f === 'saved' ? S.saved : FAMILIES.filter((x) => !f || x.id === f).flatMap((x) => x.kinds.map((k) => one(current(k))));
      draw.list = l; box.innerHTML = l.length ? l.map((x, i) => `<button class="fx fx-b" data-i="${i}" aria-label="${esc(KINDS[x.k].name)}. ${esc(KINDS[x.k].say)}">${wave(x.k, desk.peek(spec(x)))}<i class="fx-at"></i><b>${esc(KINDS[x.k].name)}</b><small>${esc(KINDS[x.k].say.replace(/\. Loops$/, ''))}</small></button>`).join('') : `<p class="none">${f === 'saved' && !q ? 'Nothing saved yet. Press the heart next to an effect on the Effects page.' : 'Nothing by that name yet. Try what it does, like “hit” or “rise”.'}</p>`;
      box.scrollTop = 0; mark();
    };
    const mark = () => { $$('.fx', box).forEach((b) => b.classList.toggle('on', !!c && draw.list[+b.dataset.i] === c.from)); $('.fxk-f p', d).innerHTML = c ? `<b>${esc(KINDS[c.k].name)}</b> #${c.s}` : 'Press one to hear it'; $('[data-ok]', d).disabled = $('[data-dice]', d).disabled = !c; };
    const tick = () => { const p = desk.now(), mine = p && p.key === 'pick'; $$('.fx', box).forEach((b) => { const on = !!mine && b.classList.contains('on'); b.classList.toggle('play', on); b.style.setProperty('--at', on ? p.p * 100 + '%' : '0%'); }); if (mine) ui.poke(); };
    async function hearIt() { const mine = ++me; now.player.unlock(); if (now.player.playing) now.player.pause(); try { const x = await desk.get(spec(c)); if (x && mine === me && !off) { desk.play(x, { key: 'pick' }); const w = $('.fx.on .fxw', box); if (w) w.outerHTML = wave(c.k, x); ui.poke(); } } catch (e) { console.error(e); if (mine === me) ui.toast('That effect could not be made. Check your connection and try again.'); } }
    const done = () => { if (!c) return; const { k, s, n, p } = c; d.close(); o.pick({ k, s, n, p }); };
    if (kept === 'saved' ? S.saved.length : FAMILIES.some((x) => x.id === kept)) f = kept; if (o.k) f = KINDS[o.k].family;
    ui.painters.add(tick); draw(); if (!M.TOUCH) field.focus();
    const on = $('.fx-cats [aria-pressed=true]', d); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
    field.addEventListener('input', draw); field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && draw.list.length) { e.preventDefault(); $('.fx', box).click(); } });
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.f != null) { f = pick.f = b.dataset.f; field.value = ''; draw(); } else if (b.dataset.i != null) { const x = draw.list[+b.dataset.i]; c = Object.assign({}, x, { from: x }); mark(); hearIt(); } else if ('dice' in b.dataset) { c.s = 1 + Math.floor(Math.random() * 46654); mark(); hearIt(); } else if ('ok' in b.dataset) done();
    });
    box.addEventListener('dblclick', (e) => { if (e.target.closest('.fx')) done(); });
    let over = 0; box.addEventListener('pointerover', (e) => { const b = e.pointerType === 'mouse' && e.target.closest('.fx'); if (!b) return; clearTimeout(over); over = setTimeout(() => { const x = draw.list[+b.dataset.i]; if (x && !off) desk.get(spec(x), { soon: true }).catch(() => {}); }, 90); });
  }

  const path = (q) => { const s = new URLSearchParams(); if (q.f) s.set('f', q.f); if (q.q) s.set('q', q.q); const t = s.toString(); return 'effects' + (t ? '?' + t : ''); };
  function init(box) {
    el = box; restore();
    el.innerHTML = `<div class="fx-l" data-scroll><div class="wrap"><div class="fx-top"><h1>Sound effects</h1><p>${Object.keys(KINDS).length} effects, each in more than 46,000 versions, made on your device.</p></div>
        <div class="find">${icon('search')}<input id="fxq" type="search" placeholder="Find an effect, like “deep boom” or “whoosh”" aria-label="Find an effect" autocomplete="off" spellcheck="false"><button class="ib" data-clear aria-label="Clear" hidden>${icon('close')}</button></div>
        <div class="fx-cats" role="group" aria-label="Kinds of effects"><button data-f="">All</button><button data-f="saved">${icon('heart')}Saved<small></small></button>${FAMILIES.map((f) => `<button data-f="${f.id}">${esc(f.name)}</button>`).join('')}</div>
        <div class="fx-list"></div></div></div><aside class="fxp" aria-label="The chosen effect"></aside>`;
    list = $('.fx-list', el); side = $('.fxp', el);
    const q = $('#fxq', el); let t = 0, over = 0;
    const search = () => { clearTimeout(t); ui.go(path({ f: q.value.trim() ? '' : Q.f, q: q.value.trim() }), { replace: true }); };
    q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(search, 160); }); q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { search(); if (M.TOUCH) q.blur(); } });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const p = b.closest('.fx'), d = b.dataset;
      if (p) {
        const k = p.dataset.k; if (p.dataset.own != null) { const c = S.saved[+p.dataset.own]; if (!same(c, current(k))) { quiet(); change(k, { s: c.s, n: c.n, p: c.p }); if (c.r != null) S.key = { r: c.r, m: c.m }; else if (facts(k).keyed) S.key = null; S.k = k; shown = ''; } }
        if ('dice' in d) fresh(k); else { asked(k); press(k); }
      } else if (d.f != null) ui.go(path({ f: d.f, q: '' }), { top: true }); else if ('all' in d || 'clear' in d) { ui.go(path({ f: '', q: '' }), { top: true }); if ('clear' in d) q.focus(); } else if ('dlall' in d) downloadAll();
      else if (d.s) { change(S.k, { s: +d.s }); drawSide(); hear(); } else if (d.a === 'play') press(S.k); else if (d.a === 'new') fresh(); else if (d.a === 'heart') save(); else if (d.a === 'clear') clear(); else if (d.a === 'add') add(); else if (d.a === 'put') MG.host.putEffect(forHost()); else if (d.a === 'up') { S.up = !S.up; keep(); drawSide(); }
      else if (d.a === 'files') ui.menu(b, [...(MG.host ? [...MG.host.effectActions(forHost), 'Save as a file'] : []), { label: 'WAV', hint: 'Ready for any editor', icon: 'download', act: () => download('wav') }, { label: 'Studio WAV', hint: '24-bit, 48 kHz', icon: 'video', act: () => download('studio') }, ui.canShare && { label: 'Share…', hint: 'Send it to another app', icon: 'share', act: () => download('wav', true) }], { label: MG.host ? 'Add to timeline' : 'Download', end: true });
    });
    // the mouse rests on a pad: have it ready
    list.addEventListener('pointerover', (e) => { const p = e.pointerType === 'mouse' && e.target.closest('.fx'); if (!p) return; clearTimeout(over); over = setTimeout(() => { const c = p.dataset.own != null ? S.saved[+p.dataset.own] : current(p.dataset.k); if (c) desk.get(specOf(c), { soon: true }).catch(() => {}); }, 90); });
    list.addEventListener('pointerleave', () => clearTimeout(over));
    list.addEventListener('keydown', (e) => { // the arrow keys go from pad to pad
      const b = e.target.closest('.fx-b'), all = $$('.fx-b', list), i = all.indexOf(b); if (!b || !/^Arrow/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
      let to = { ArrowLeft: all[i - 1], ArrowRight: all[i + 1] }[e.key];
      if (/Up|Down/.test(e.key)) { const r = b.getBoundingClientRect(), dir = e.key === 'ArrowDown' ? 1 : -1; let best = Infinity; for (const x of all) { const q2 = x.getBoundingClientRect(), dy = (q2.top - r.top) * dir; if (dy < 4) continue; const far = dy * 10 + Math.abs(q2.left - r.left); if (far < best) { best = far; to = x; } } }
      e.preventDefault(); e.stopPropagation(); if (to) { to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest' }); }
    });
    let late = 0;
    bindDials(side, () => current(S.k), (x, done) => { change(S.k, x); clearTimeout(late); if (done) { drawSide(); hear(); } else late = setTimeout(() => desk.get(specOf(current(S.k)), { soon: true }).catch(() => {}), 160); }); // while the slider moves, it is already being made
    side.addEventListener('input', (e) => { if (!e.target.matches('.fxp-word')) return; S.word = e.target.value.trimStart().slice(0, 24); keep(); const m = $('.fxp-m', side); if (m) m.outerHTML = stage.html(KINDS[S.k], word()); });
    side.addEventListener('change', (e) => {
      if (e.target.matches('.fxp-ph')) { S.phone = e.target.checked; keep(); hear(); } else if (e.target.matches('.fxp-key select')) { const v = e.target.value; S.key = v ? { r: parseInt(v, 10), m: v.endsWith('m') } : null; keep(); hear(); }
    });
    desk.on(state); ui.painters.add(frame);
    now.on('track', () => { if (!el.hidden) drawSide(); });
    now.on('state', () => { const p = desk.now(); if (now.player.playing && p) desk.stop(); }); // the song or an effect, not both
  }
  function show(to, was) {
    const f = to.query.get('f') || '', q = to.query.get('q') || ''; Q = { f: f === 'saved' || FAMILIES.some((x) => x.id === f) ? f : '', q };
    const box = $('#fxq', el); if (document.activeElement !== box) box.value = q; $('[data-clear]', el).hidden = !q;
    drawList(); drawSide(!was || was.page !== 'effects');
    const on = $('.fx-cats [aria-pressed=true]', el); if (on) { const r = on.parentNode; r.scrollLeft = on.offsetLeft - r.clientWidth / 2 + on.offsetWidth / 2; }
  }
  function key(e, k) {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.code === 'Space') { const p = e.target.closest('.fx'); if (p) asked(p.dataset.k); press(p ? p.dataset.k : S.k); return true; }
    if (k === 'v') { fresh(); return true; }
    if (k === 's') { save(); return true; }
    if (k === '/') { $('#fxq', el).focus(); return true; }
    return false;
  }
  MG.effects = { title: 'Sound effects', init, show, key, pick, wave, find, dials, paintDials, bindDials, seconds, SAY, pad, get saved() { return S.saved; } };
})();
