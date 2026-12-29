/* Effects: every sound effect as a pad to press. The list shows the first version of each; "New version" makes another one of
   more than 46,000, and the controls shape it. What was chosen, changed and saved is remembered. The list, the search, the
   drawings and the controls are also used by the Effects tab of a song (fx-panel.js). */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, FX = MG.fx, desk = MG.desk, stage = MG.stage, now = MG.now, ui = MG.ui, { esc, $, $$ } = ui, { icon } = MG, { KINDS, FAMILIES, KNOBS, FORM, LOOPS, line: LINE, PARTS: LAYERS, readMix, writeMix } = FX, { facts } = MG.fxSong;
  const KEY = 'bgm.fx.v1', FIRST = 1, STACK = MG.fxStack;
  /** Headings within a long group: the effect each one starts at. */
  const PARTS = { words: { wleft: 'Coming and going', wpop: 'Landing on the spot', wletters: 'Letters and words', wunder: 'Pens, light and paper' }, zoom: { zpunch: 'Punchy', zslow: 'Slow' }, build: { drumbuild: 'Club and street', dwar: 'Film and stage', dtribe: 'Hands and skins', ddoor: 'With a twist' }, drop: { bhouse: 'Where they all come from', kfull: 'Fuller', kbare: 'Bare bones', ktwo: 'More than one hit' }, steel: { mriser: 'Metal rising', mcable: 'Struck, bent and torn' }, combo: { cboom: 'Hits', cwhoosh: 'Moves', cbuild: 'Builds', csignal: 'Textures' } };
  /** Families that are shown below another one too, because they belong together: what a build leads to. */
  const ALSO = { build: ['drop'] };
  const SAY = {
    boom: 'For titles, cuts and reveals', bass: 'Clean and tight, felt more than heard', whoosh: 'For transitions and fast moves', words: 'For text that moves: each one sounds the way the word goes', zoom: 'Punchy ones that land, slow ones that pull you in', riser: 'They build up to the moment that matters', build: 'Drums that lead up to the drop: long, full and round, with no metal in them', drop: 'How a drum build should end: one deep kick, big drums, nothing that rings', steel: 'Risers, scrapes, cables, blades and heavy doors', grain: 'Sounds cut into splinters and put together anew', combo: 'Grains together with bass, metal, glass, voices and fire', fall: 'For endings, fails and sudden silence', hit: 'Brass, strings and drums in one blow', glitch: 'Screens, errors and bad signals',
    ui: 'For buttons, menus and pop-ups', life: 'Things everyone recognizes', fun: 'Cartoon and comedy', game: 'Lasers, coins and other worlds', horror: 'Creaks, breath and bad news', nature: 'Weather and wildlife', room: 'What silence sounds like somewhere',
  };

  // ------------------------------------------------------------------ drawing: the loudest moment of every column, in one colour, around a thin line
  /** How high each column is (0 to 1), from a finished sound, from a picture as text, or from the one of the first version. Stacks saved before 2026-12-25 have a coarser picture, in three rows. */
  const heights = (k, x) => { const t = x && typeof x !== 'string' ? x.look : x || MG.fxLooks[k][0]; if (typeof t !== 'string') return [...t]; if (!t.includes(' ')) return FX.unsketch(t); const [a, b, c] = t.split(' ').map((r) => [...r].map((v) => (parseInt(v, 36) / 35) ** 2)); return a.map((v, i) => Math.max(v, b[i], c[i] * 0.7)); };
  /** A sound as a picture. cols: how many columns, best one for each pixel. part: what is left of it on a timeline (fxSong.heard); it looks as it does in the whole picture. */
  function wave(k, x, cols = FX.PICTURE, part = null) {
    let h = heights(k, x && x.whole ? x.whole : x); const n = h.length, some = part && part.a + part.z > 0 ? part : null; if (some) cols = Math.round((cols * some.all) / some.sec);
    if (n > cols) h = Array.from({ length: cols }, (_, i) => Math.max(...h.slice(Math.floor((i * n) / cols), Math.max(Math.floor((i * n) / cols) + 1, Math.floor(((i + 1) * n) / cols)))));
    const top = Math.max(0.01, ...h); if (some) { const i = Math.min(h.length - 1, Math.floor((some.a / some.all) * h.length)); h = h.slice(i, Math.max(i + 1, Math.ceil((1 - some.z / some.all) * h.length))); } const c = h.length, y = h.map((v) => Math.round((v / top) * 195) / 10);
    let d = 'M0 20'; for (let i = 0; i < c; i++) d += `V${20 - y[i]}H${i + 1}`; for (let i = c - 1; i >= 0; i--) d += `V${20 + y[i]}H${i}`;
    return `<svg class="fxw${k[0] === '@' ? ' my' : ''}" viewBox="0 0 ${c} 40" preserveAspectRatio="none" aria-hidden="true"><path class="z" d="M0 20H${c}"/><path d="${d}Z"/></svg>`;
  }

  // ------------------------------------------------------------------ finding one by what it is called or what it is for
  const FILLER = new Set('a an the for and with of to in on my some sound sounds effect effects sfx fx noise please like video'.split(' '));
  // words that say how it should be, not what it is
  const HOW = { big: { bass: 7, space: 7 }, huge: { bass: 8, space: 8 }, massive: { bass: 8, space: 8 }, heavy: { bass: 8 }, bassy: { bass: 8 }, small: { space: 3, bass: 3 }, dark: { tone: 2 }, bright: { tone: 8 }, dull: { tone: 2 }, dry: { space: 1 }, echo: { space: 9 }, distorted: { grit: 9 }, dirty: { grit: 8 }, clean: { grit: 2 }, low: { pitch: -5 }, high: { pitch: 5 }, hard: { punch: 8 }, punchy: { punch: 8 }, soft: { punch: 2, tone: 3 }, short: { n: 0.4 }, quick: { n: 0.4 }, long: { n: 2.2 }, slow: { n: 1.8 },
    reversed: { back: 1 }, backwards: { back: 1 }, reverse: { back: 1 }, echoing: { echo: 6 }, repeating: { echo: 7 }, wobbly: { shake: 5 }, xsoftend: { way: 'softend' }, xstrongend: { way: 'strongend' }, xdead: { way: 'dead' }, xtail: { way: 'tail' }, xsoftstart: { way: 'softstart' }, xnohit: { way: 'nohit' } };
  // “without metal”, “no drums”: a part that should be left out
  const LESS = { bass: 'bass|sub|low end', drum: 'drums?|kick', snap: 'attack', metal: 'metal|metallic|steel|iron', cym: 'cymbals?|gongs?', crack: 'crack', wood: 'wood', bell: 'bells?|chimes?', glass: 'glass', air: 'air|wind', rumble: 'rumble', noise: 'noise|hiss', bits: 'debris', grain: 'grains?', synth: 'synths?', voice: 'voices?|choir', strings: 'strings?', brass: 'brass|horns?', water: 'water', ring: 'ring|ringing', tick: 'ticks?|clicks?', hum: 'hum', breath: 'breath', crackle: 'crackle', snare: 'snares?', clap: 'claps?', tom: 'toms?', shake: 'shakers?', log: 'log drums?', buzz: 'buzz|buzzing' };
  for (const id in LESS) HOW['xno' + id] = { off: id };
  // two words that belong together: “soft end”
  const END = '(end|ending|finish|landing|stop)', PHRASES = [[`(soft|softer|gentle|smooth|quiet|fading) ${END}`, 'xsoftend'], [`(hard|harder|strong|stronger|sharp|big) ${END}`, 'xstrongend'], [`(sudden|abrupt|dead|short) ${END}|stops dead|cut off`, 'xdead'], ['long (tail|ending|end|fade)|fade out|fades out', 'xtail'], ['(soft|softer|gentle|slow|smooth) (start|beginning)|fade in|fades in', 'xsoftstart'], ['(no|without|without a) hit', 'xnohit'], ...Object.keys(LESS).map((id) => [`(?:no|without|minus|remove|less) (?:the |any |a )?(?:${LESS[id]})(?: sounds?)?`, 'xno' + id])].map(([a, b]) => [new RegExp(`\\b(?:${a})\\b`, 'g'), b]);
  const text = {};
  for (const f of FAMILIES) for (const k of f.kinds) { const x = KINDS[k], w = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' '); text[k] = { name: w(x.name), say: w(x.say), words: w(x.words), family: w(f.name) }; }
  const near = (list, w) => { const s = w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w; return list.some((x) => x === w || x === s) ? 1 : w.length > 2 && list.some((x) => x.startsWith(s) || (x.length > 3 && s.startsWith(x))) ? 0.7 : 0; };
  const hits = (k, w) => { const t = text[k]; if (!t) return 0; return Math.max(near(t.name, w) * 5, near(t.words, w) * 3, near(t.family, w) * 2.5, near(t.say, w) * 1.5) + (k === w ? 0.5 : 0); }; // “glass” is first of all glass breaking
  /** {list: kinds, best first; said: the words that describe how it should be} */
  function find(q) {
    let t = q.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); for (const [a, b] of PHRASES) t = t.replace(a, b);
    const words = t.split(' ').filter((w) => w && !FILLER.has(w)), all = FAMILIES.flatMap((f) => f.kinds);
    const said = words.filter((w) => HOW[w] && words.some((v) => v !== w && !HOW[v] && all.some((k) => hits(k, v)))), what = words.filter((w) => !said.includes(w));
    const score = (k) => { const l = what.map((w) => hits(k, w)), all = l.reduce((a, b) => a + b, 0), n = l.every(Boolean) ? all : all / 10; return n && n + said.reduce((a, w) => a + hits(k, w) * 0.9, 0) * (l.every(Boolean) ? 1 : 0.1); }; // “slow zoom”: first the ones that are slow by nature
    const ranked = all.map((k, i) => [score(k), i, k]).filter((x) => x[0]).sort((a, b) => b[0] - a[0] || a[1] - b[1]), whole = ranked.some((x) => x[0] >= 1.5);
    return { list: ranked.filter((x) => !whole || x[0] >= 1).map((x) => x[2]), said };
  }

  // ------------------------------------------------------------------ the controls of an effect
  const signed = (v, d) => (v === d ? 'Normal' : (v > d ? '+' : '−') + Math.abs(v - d)), either = (less, more, d = 0, same = 'Normal') => (v) => (v === d ? same : `${v < d ? less : more} ${Math.abs(v - d)}`), hz = (v) => { const x = FX.flutter(v); return `${x < 9.5 ? x.toFixed(1) : Math.round(x)} a second`; };
  const DIAL = {
    bass: ['Bass', (v) => (v === 0 ? 'Off' : signed(v, 5))], punch: ['Punch', (v) => (v === 0 ? 'Off' : signed(v, 5))], tone: ['Tone', (v) => (v === 5 ? 'Normal' : v < 5 ? 'Darker ' + (5 - v) : 'Brighter ' + (v - 5))],
    pitch: ['Pitch', (v) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} ${Math.abs(v) === 1 ? 'semitone' : 'semitones'}` : 'Normal')], grit: ['Grit', (v) => (v === 0 ? 'Clean' : signed(v, 5))], space: ['Space', (v) => (v === 0 ? 'Dry' : signed(v, 5))],
    start: ['Start', either('Softer', 'Sharper', 5)], swell: ['Swell before it', (v) => (v ? '+' + v : 'None')], hit: ['Hit', either('Softer', 'Harder', 5)], end: ['End', (v) => (v === 10 ? 'Stops dead' : either('Softer', 'Harder', 5)(v))], tail: ['Tail', (v) => (v ? '+' + v : 'Normal')],
    bend: ['Pitch moves', either('Falls', 'Rises', 0, 'Stays')], open: ['Tone moves', either('Closes', 'Opens', 0, 'Stays')], side: ['Side to side', either('To the left', 'To the right', 0, 'Stays')], shake: ['Flutter', (v) => (v ? '+' + v : 'Off')], pace: ['Flutter speed', hz], echo: ['Echo', (v) => (v ? '+' + v : 'Off')], gap: ['Echo gap', (v) => `${FX.pause(v).toFixed(2)} s`],
  };
  const SHAPE = ['start', 'swell', 'hit', 'end', 'tail'], MOTION = ['bend', 'open', 'side', 'shake', 'pace', 'echo', 'gap'], baseOf = (id) => (id in FORM ? FORM[id][0] : KNOBS[id]);
  /** Where its key moment is: it starts with its hit, it leads up to one, or it goes there and on. */
  const build = (k) => { const f = facts(k); return f.lead < 0.06 ? 'hit' : MG.fxSong.rises(k) || f.lead > 0.72 * f.sec ? 'rise' : 'mid'; };
  /** Ready-made shapes. keys: what they set, or take back. */
  const WAYS = [
    { id: 'softend', name: 'Soft end', say: 'Fades away gently instead of landing hard', keys: ['hit', 'end'], p: (b) => (b === 'hit' ? { end: 0 } : { hit: 1, end: 1 }) },
    { id: 'strongend', name: 'Strong end', say: 'Lands harder', keys: ['hit', 'end'], p: (b) => b !== 'hit' && { hit: 10, end: 7 } },
    { id: 'dead', name: 'Stops dead', say: 'Nothing rings on', keys: ['hit', 'end'], p: () => ({ end: 10 }) },
    { id: 'nohit', name: 'No hit', say: 'Only the way there', keys: ['hit', 'end'], p: (b) => b === 'mid' && { hit: 0 } },
    { id: 'tail', name: 'Long tail', say: 'Rings on in a big room', keys: ['tail'], p: () => ({ tail: 6 }) },
    { id: 'softstart', name: 'Soft start', say: 'Comes in gently', keys: ['start', 'swell'], p: () => ({ start: 0 }) },
    { id: 'straight', name: 'Straight in', say: 'Without the way there', keys: ['start', 'swell'], p: (b) => b !== 'hit' && { start: 10 } },
    { id: 'swell', name: 'Swells in', say: 'Its own echo leads up to it, backwards', keys: ['start', 'swell'], p: () => ({ swell: 6 }) },
    { id: 'echo', name: 'Echoes', say: 'Repeats, and dies away', keys: ['echo', 'gap'], p: () => ({ echo: 6 }) },
  ];
  const wayOf = (id, k) => (KINDS[k].loop ? null : WAYS.find((w) => w.id === id).p(build(k)) || null), fits = (w, c) => { const p = wayOf(w.id, c.k); return !!p && w.keys.every((k) => (c.p[k] == null ? FORM[k][0] : c.p[k]) === (p[k] == null ? FORM[k][0] : p[k])); };
  const edited = (c) => !!(c.n || Object.keys(c.p).length);
  const lenAt = (k, p) => { const [a, , b] = KINDS[k].sec; return Math.round(a * Math.pow(b / a, p / 100) * 100) / 100; }, lenTo = (k, n) => { const [a, , b] = KINDS[k].sec; return Math.round((Math.log(M.clamp(n, a, b) / a) / Math.log(b / a)) * 100); };
  const seconds = (n) => (n >= 60 ? M.fmt(n) : (n < 1 ? n.toFixed(2) : n.toFixed(1)) + ' s');
  let ids = 0;
  const tabOf = (k, one) => ((KINDS[k].loop && S.tab === 'shape') || (one && S.tab === 'parts') ? 'sound' : S.tab);
  /** Everything that can be changed about this kind, on four tabs. c: {k, n, p}. skip: controls that stand somewhere else. own: with a picture of its own to draw the volume on. */
  function dials(c, skip = [], own = false) {
    const kind = KINDS[c.k], uid = 'fxd' + ++ids, row = (id, label, more) => `<div class="ctl" data-dial="${id}"${id === 'pace' || id === 'gap' ? ' hidden' : ''}><div class="ctl-h"><label for="${uid}${id}">${label}</label><span class="v"></span><button class="auto" title="Back to how it was made" hidden>Reset</button></div><input type="range" id="${uid}${id}" ${more}></div>`;
    const form = (list) => list.filter((k) => !kind.loop || LOOPS.includes(k)).map((k) => row(k, DIAL[k][0], `min="${FORM[k][1]}" max="${FORM[k][2]}" step="1"`)).join(''), pane = (id, html) => `<div class="fxp-k" data-in="${id}">${html}</div>`;
    const tabs = [['parts', 'Parts'], ['sound', 'Sound'], ['shape', 'Shape'], ['motion', 'Motion']].filter(([id]) => id !== 'shape' || !kind.loop);
    return `<div class="fxd"><button data-w="plain" title="Hear it as it was, without losing your changes">Hear the default</button><button data-w="reset">Back to default</button></div>
      <div class="fxt" role="tablist" aria-label="What to change">${tabs.map(([id, name]) => `<button role="tab" data-tab="${id}">${name}<i></i></button>`).join('')}</div>`
      + pane('parts', '') + pane('sound', kind.knobs.filter((k) => !skip.includes(k)).map((k) => row(k, DIAL[k][0], k === 'pitch' ? 'min="-12" max="12" step="1"' : 'min="0" max="10" step="1"')).join('') + (facts(c.k).long && !skip.includes('n') ? row('n', 'Length', 'min="0" max="100" step="1"') : ''))
      + (kind.loop ? '' : pane('shape', `<div class="fxy" role="group" aria-label="Ready-made shapes">${WAYS.filter((w) => wayOf(w.id, c.k)).map((w) => `<button data-way="${w.id}" title="${w.say}">${w.name}</button>`).join('')}</div>${own ? `<div class="fxl-b"><span class="fxl-w"></span>${LINES}</div>` : ''}<div class="ctl fxl-h"><div class="ctl-h"><span class="lab">Volume line</span><button class="auto" data-w="line" title="Back to how it was made" hidden>Reset</button></div><p>${M.TOUCH ? 'Drag' : 'Drag the dots or click'} in the picture: up is louder, down is quieter.</p></div>${form(SHAPE)}`))
      + pane('motion', form(MOTION));
  }
  /** What a sound is made of, in this version; as long as it isn't made yet, in the last one, or in the first. */
  function partsOf(box, c, x) {
    if (x && x.parts) box.made = { k: c.k, l: x.parts }; const l = box.made && box.made.k === c.k ? box.made.l : facts(c.k).parts, set = readMix(c.p.mix);
    return FX.PART_IDS.filter((p) => l.includes(p) || set[p] != null);
  }
  /** A row for each part: on or off, how loud, and heard by itself. */
  function paintParts(box, c, list) {
    const pane = $('[data-in=parts]', box), set = readMix(c.p.mix), is = c.k + '/' + list.join();
    if (pane.dataset.is !== is) {
      pane.dataset.is = is;
      pane.innerHTML = '<p class="fxq-t">Turn off what you don’t want to hear. New versions keep it that way.</p>' + list.map((p) => `<div class="fxq" data-part="${p}"><button class="fxq-n" data-w="part"><span></span><b>${LAYERS[p]}</b></button><input type="range" min="0" max="20" step="1" aria-label="${LAYERS[p]}: how loud"><span class="v"></span><button class="ib" data-w="lone" aria-label="Hear only ${LAYERS[p]}" title="Hear only this">${icon('solo')}</button></div>`).join('');
    }
    $$('[data-part]', pane).forEach((d) => {
      const p = d.dataset.part, v = set[p] == null ? 10 : set[p], r = $('input', d), b = $('.fxq-n', d); if (!r.matches(':active')) r.value = v; r.style.setProperty('--p', r.value * 5 + '%');
      const say = v ? loud(v) : 'Off'; $('.v', d).textContent = say; r.setAttribute('aria-valuetext', say); d.classList.toggle('off', !v); d.classList.toggle('set', v !== 10); b.setAttribute('aria-pressed', !!v); b.title = v ? 'Turn it off' : 'Turn it on'; $('span', b).innerHTML = icon(v ? 'volume' : 'muted'); $('[data-w=lone]', d).setAttribute('aria-pressed', box.lone === p);
    });
  }
  /** Shows which part is heard by itself. */
  const paintLone = (box, p) => { box.lone = p; $$('[data-w=lone]', box).forEach((b) => b.setAttribute('aria-pressed', !!p && b.closest('[data-part]').dataset.part === p)); };
  function paintDials(box, c, x) {
    const list = partsOf(box, c, x), one = list.length < 2, tab = tabOf(c.k, one), on = { parts: !!c.p.mix, sound: !!c.n || Object.keys(c.p).some((k) => k in KNOBS), shape: SHAPE.some((k) => c.p[k] != null) || !!c.p.line, motion: MOTION.some((k) => c.p[k] != null) };
    if (!one) paintParts(box, c, list);
    $$('[data-tab]', box).forEach((b) => { b.hidden = one && b.dataset.tab === 'parts'; b.setAttribute('aria-selected', b.dataset.tab === tab); b.classList.toggle('has', on[b.dataset.tab]); }); $$('[data-in]', box).forEach((d) => { d.hidden = d.dataset.in !== tab; }); box.classList.toggle('shaping', tab === 'shape');
    const bar = $('.fxd', box); if (bar) bar.classList.toggle('on', edited(c) && (Object.keys(c.p).length > 0 || !bar.closest('.fxs')));
    $$('[data-way]', box).forEach((b) => b.setAttribute('aria-pressed', fits(WAYS.find((w) => w.id === b.dataset.way), c)));
    $$('[data-w=back]', box).forEach((b) => b.setAttribute('aria-pressed', !!c.p.back)); $$('[data-w=line]', box).forEach((b) => { b.hidden = !c.p.line; });
    $$('[data-dial]', box).forEach((d) => {
      const id = d.dataset.dial; if (id === 'pace' || id === 'gap') d.hidden = !c.p[id === 'pace' ? 'shake' : 'echo'];
      const r = $('input', d), base = id === 'n' ? null : baseOf(id), v = id === 'n' ? c.n : c.p[id] == null ? base : c.p[id], at = id === 'n' ? lenTo(c.k, v || KINDS[c.k].sec[1]) : v;
      if (!r.matches(':active')) r.value = at;
      r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min)) * 100 + '%');
      const say = id === 'n' ? (v ? seconds(v) : 'Auto') : DIAL[id][1](v); $('.v', d).textContent = say; r.setAttribute('aria-valuetext', say); $('.auto', d).hidden = v === base;
    });
    paintLine(box, c, x);
  }

  // ---------------------------------------------------------------- the volume line: drawn over the picture of the sound
  const LINES = '<div class="fxl" role="group" aria-label="Volume from moment to moment" hidden><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="z" d="M0 50H100"/><path class="n"/></svg><output hidden></output></div>';
  /** Where in the picture the sound itself starts, lands and ends, in seconds. */
  const frameOf = (c, x) => { const f = facts(c.k), sec = x ? x.sec : f.sec, own = (x && x.own) || [0, sec]; return { a: own[0], b: Math.max(own[1], own[0] + 0.02), lead: clampTo(x ? x.lead : f.lead, own), sec }; }, clampTo = (t, [a, b]) => M.clamp(t, a, b);
  /** The points of the line; where nothing was drawn yet, five in a row to start with, one of them on the hit. */
  function pointsOf(c, f) {
    if (c.p.line) return LINE.read(c.p.line);
    const { a, b, lead } = f, p = (lead - a) / (b - a), at = p > 0.14 && p < 0.86 ? [a, (a + lead) / 2, lead, (lead + b) / 2, b] : [0, 0.25, 0.5, 0.75, 1].map((q) => a + (b - a) * q);
    return at.map((t) => [Math.round(LINE.place(t, a, lead, b)), 10]).filter(([u], i, l) => !i || u > l[i - 1][0]);
  }
  const loud = (y) => `${Math.round(LINE.gain(y) * 100)}%`;
  function paintLine(box, c, x) {
    const el = $('.fxl', box); if (!el) return; el.hidden = tabOf(c.k) !== 'shape' || !!KINDS[c.k].loop; if (x !== undefined) el.x = x; if (el.hidden) return;
    const f = frameOf(c, el.x), l = pointsOf(c, f), X = (u) => (LINE.time(u, f.a, f.lead, f.b) / f.sec) * 100, Y = (y) => 93 - y * 4.3, dots = $$('button', el);
    $('.n', el).setAttribute('d', `M${X(l[0][0]).toFixed(2)} ${Y(l[0][1])}` + l.slice(1).map(([u, y]) => `L${X(u).toFixed(2)} ${Y(y)}`).join('')); el.classList.toggle('on', !!c.p.line);
    while (dots.length > l.length) dots.pop().remove(); while (dots.length < l.length) { const b = document.createElement('button'); b.setAttribute('role', 'slider'); b.setAttribute('aria-valuemin', 0); b.setAttribute('aria-valuemax', 20); el.append(b); dots.push(b); }
    l.forEach(([u, y], i) => { const t = LINE.time(u, f.a, f.lead, f.b), b = dots[i]; b.style.left = X(u) + '%'; b.style.top = Y(y) + '%'; b.setAttribute('aria-label', `Volume at ${t.toFixed(2)} s`); b.setAttribute('aria-valuenow', y); b.setAttribute('aria-valuetext', loud(y)); });
  }
  /** Drag a dot, or press anywhere to put one there. Double-click takes it away. */
  function bindLine(box, get, set) {
    let d = null; const el = () => $('.fxl', box);
    const put = (l, done) => { const c = get(), p = Object.assign({}, c.p); if (l.every((q) => q[1] === 10)) delete p.line; else p.line = LINE.write(l); set({ p }, done); paintDials(box, get()); };
    box.addEventListener('pointerdown', (e) => {
      const at = e.target.closest('.fxl'), c = get(); if (!at || !c || e.button) return;
      const r = at.getBoundingClientRect(), f = frameOf(c, at.x), l = pointsOf(c, f).map((q) => q.slice()), dot = e.target.closest('button'); let i = dot ? $$('button', at).indexOf(dot) : -1; const place = () => { const t = M.clamp(((e.clientX - r.left) / r.width) * f.sec, f.a, f.b); return Math.round(LINE.place(t, f.a, f.lead, f.b)); };
      d = { el: at, r, f, l, i, moved: false }; at.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation();
      if (i < 0) { const u = place(), near = l.reduce((a, q, j) => (Math.abs(q[0] - u) < Math.abs(l[a][0] - u) ? j : a), 0); if (l.length >= 9 || Math.abs(l[near][0] - u) < 3) i = near; else { i = l.findIndex((q) => q[0] > u); if (i < 0) i = l.length - 1; l.splice(i, 0, [u, 10]); d.moved = true; } d.i = i; go(e); }
      const b = $$('button', at)[d.i]; if (b) b.focus({ preventScroll: true });
    });
    function go(e) {
      const { r, f, l, i } = d, q = l[i], y = M.clamp(Math.round((93 - ((e.clientY - r.top) / r.height) * 100) / 4.3), 0, 20); let u = q[0];
      if (i && i < l.length - 1) u = M.clamp(Math.round(LINE.place(M.clamp(((e.clientX - r.left) / r.width) * f.sec, f.a, f.b), f.a, f.lead, f.b)), l[i - 1][0] + 1, l[i + 1][0] - 1);
      if (u === q[0] && y === q[1]) return; l[i] = [u, y]; d.moved = true; put(l, false);
      const o = $('output', d.el), t = LINE.time(u, f.a, f.lead, f.b); o.hidden = false; o.textContent = loud(y); o.style.left = M.clamp((t / f.sec) * 100, 9, 91) + '%'; o.style.top = 93 - y * 4.3 + '%'; o.classList.toggle('low', y > 13);
    }
    box.addEventListener('pointermove', (e) => { if (d) go(e); });
    const up = (e) => { if (!d) return; const { l, moved } = d; $('output', d.el).hidden = true; d = null; if (moved) put(l, true); }; box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    const drop = (b) => { const c = get(), l = pointsOf(c, frameOf(c, el().x)), i = $$('button', el()).indexOf(b); if (i > 0 && i < l.length - 1) { l.splice(i, 1); put(l, true); } };
    box.addEventListener('dblclick', (e) => { const b = e.target.closest('.fxl button'); if (b) { e.stopPropagation(); drop(b); } });
    box.addEventListener('keydown', (e) => {
      const b = e.target.closest('.fxl button'); if (!b || e.ctrlKey || e.metaKey || e.altKey) return; const way = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-3, 0], ArrowRight: [3, 0] }[e.key], out = e.key === 'Delete' || e.key === 'Backspace'; if (!way && !out) return;
      e.preventDefault(); e.stopPropagation(); if (out) { drop(b); return; } const c = get(), l = pointsOf(c, frameOf(c, el().x)).map((q) => q.slice()), i = $$('button', el()).indexOf(b), q = l[i]; q[1] = M.clamp(q[1] + way[1], 0, 20); if (i && i < l.length - 1) q[0] = M.clamp(q[0] + way[0], l[i - 1][0] + 1, l[i + 1][0] - 1); put(l, true);
    });
  }
  /** Listens to everything in `dials`. get(): the effect; set(change, done): what was changed in it. more: plain() plays the default, reset() goes back to it, lone(part) plays one part by itself. */
  function bindDials(box, get, set, more = {}) {
    const put = (d, v, done) => { const id = d.dataset.dial, c = get(); if (!c) return; if (id === 'n') set({ n: v }, done); else { const p = Object.assign({}, c.p); if (v == null || v === baseOf(id)) delete p[id]; else p[id] = v; if (!p.shake) delete p.pace; if (!p.echo) delete p.gap; set({ p }, done); } paintDials(box, get()); };
    const was = {}; // how loud a part was before it was turned off
    const level = (part, v, done) => { const c = get(); if (!c) return; const set1 = readMix(c.p.mix), p = Object.assign({}, c.p); if (!v && set1[part]) was[c.k + part] = set1[part]; set1[part] = v; p.mix = writeMix(set1); if (!p.mix) delete p.mix; set({ p }, done); paintDials(box, get()); };
    const on = (e, done) => { const q = e.target.closest('[data-part]'), d = e.target.closest('[data-dial]'); if (q) { level(q.dataset.part, +e.target.value, done); return; } if (!d) return; const r = e.target; put(d, d.dataset.dial === 'n' ? lenAt(get().k, +r.value) : +r.value, done); };
    box.addEventListener('input', (e) => on(e, false)); box.addEventListener('change', (e) => on(e, true));
    box.addEventListener('click', (e) => { const b = e.target.closest('.auto'); if (b && b.closest('[data-dial]')) put(b.closest('[data-dial]'), null, true); });
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button'), c = b && get(); if (!c) return; const w = b.dataset.w, p = Object.assign({}, c.p);
      const part = b.closest('[data-part]') && b.closest('[data-part]').dataset.part;
      if (w === 'part') { const v = readMix(p.mix)[part]; level(part, v === 0 ? was[c.k + part] || 10 : 0, true); } else if (w === 'lone') more.lone(part); else if (b.dataset.tab) { S.tab = b.dataset.tab; keep(); paintDials(box, c); if (more.tab) more.tab(); } else if (b.dataset.way) { const way = WAYS.find((x) => x.id === b.dataset.way), was = fits(way, c); way.keys.forEach((k) => delete p[k]); if (!was) Object.assign(p, wayOf(way.id, c.k)); set({ p }, true); paintDials(box, get()); } else if (w === 'back') { if (p.back) delete p.back; else p.back = 1; set({ p }, true); paintDials(box, get()); } else if (w === 'line') { delete p.line; set({ p }, true); paintDials(box, get()); } else if (w === 'plain') more.plain(); else if (w === 'reset') more.reset();
    });
    bindLine(box, get, set);
    box.addEventListener('dblclick', (e) => { const d = e.target.matches('input[type=range]') && e.target.closest('[data-dial]'), q = e.target.matches('input[type=range]') && e.target.closest('[data-part]'); if (d) put(d, null, true); else if (q) level(q.dataset.part, 10, true); });
  }

  // ------------------------------------------------------------------ what is chosen, changed and saved
  let S = { k: 'impact', made: {}, saved: [], phone: false, key: null, up: false, word: '', tab: 'parts', v: 2, stack: STACK.empty(), stacks: [], stackOpen: false, stackSel: -1, stackAt: null, loop: false, once: false }; // loop: effects start over at their end; once: those that are made to repeat don't
  const STACKS = 100, word = () => S.word || 'Your word';
  const keep = () => M.soon('effects', () => M.store.set(KEY, S));
  const okay = (c) => c && KINDS[c.k] && +c.s > 0;
  function restore() {
    const was = M.store.get(KEY, null); if (!was) return;
    if (KINDS[was.k]) S.k = was.k;
    for (const k in was.made || {}) if (KINDS[k]) { const c = one({ k, ...was.made[k] }); S.made[k] = { s: c.s, n: c.n, p: c.p, t: (was.made[k].t || []).filter((x) => x > 0).slice(-8) }; }
    S.saved = (was.saved || []).filter(okay).map((c) => Object.assign(one(c), { r: Number.isInteger(c.r) ? c.r : null, m: !!c.m }));
    S.stack = STACK.clean(was.stack); S.stacks = bringStacks(was.stacks); S.stackOpen = !!was.stackOpen; S.stackSel = Number.isInteger(was.stackSel) ? was.stackSel : -1; S.stackAt = Number.isFinite(was.stackAt) ? was.stackAt : null; S.loop = !!was.loop; S.once = !!was.once;
    S.tab = was.v === 2 && ['parts', 'sound', 'shape', 'motion'].includes(was.tab) ? was.tab : 'parts'; // (before that there were no parts)
    S.phone = !!was.phone; S.up = !!was.up; S.word = String(was.word || '').slice(0, 24); S.key = was.key && Number.isInteger(was.key.r) ? was.key : null;
  }
  /** Saved stacks: each with its picture, as three rows of heights. */
  const bringStacks = (l) => (Array.isArray(l) ? l : []).map((x) => Object.assign(STACK.clean(x), { look: /^([\w-]{160}|[0-9a-z]{48}( [0-9a-z]{48}){2})$/.test((x && x.look) || '') ? x.look : '', sec: +(x && x.sec) || 0 })).filter((x) => x.clips.length && x.id).slice(0, STACKS);
  /** An effect with every value in range. */
  const one = (c) => { const x = MG.fxSong.clean([Object.assign({}, c, { t: 0 })])[0]; return { k: x.k, s: x.s, n: c.n > 0 && facts(c.k).long ? M.clamp(+c.n, KINDS[c.k].sec[0], KINDS[c.k].sec[2]) : null, p: x.p }; };
  const madeOf = (k) => S.made[k] || { s: FIRST, n: null, p: {}, t: [] };
  /** The effect of this kind as it stands: its version, and what the controls were set to. */
  const current = (k) => { const m = madeOf(k), c = { k, s: m.s, n: m.n, p: m.p }; if (S.key && facts(k).keyed) { c.root = S.key.r; c.minor = S.key.m; } return c; };
  /** The effect of the stack that is being changed, if one is chosen there. */
  const onStack = () => (stack ? stack.clip : null);
  /** What the panel shows: that one, or else the chosen one of the list. */
  const target = () => { const c = onStack(); return c ? stack.spec() : current(S.k); }, idNow = () => { const c = onStack(); return c ? `stack/${stack.sel}/${c.k}` : S.k; };
  /** The same version with nothing changed. */
  const bare = (c) => Object.assign({}, c, { n: null, p: {} });
  const specOf = (c) => { const s = { k: c.k, s: c.s, n: c.n, p: c.p }; if (c.deep) s.deep = c.deep; const r = c.root != null ? c.root : c.r; if (r != null) { s.root = r; s.minor = c.root != null ? c.minor : c.m; } return s; };
  function change(k, x) { const m = Object.assign({}, madeOf(k), x); delete S.made[k]; if (m.s !== FIRST || m.n || Object.keys(m.p).length || m.t.length > 1) S.made[k] = m; const all = Object.keys(S.made); if (all.length > 80) delete S.made[all[0]]; keep(); }
  const same = (a, b) => desk.keyOf(specOf(a)) === desk.keyOf(specOf(b));
  const savedAt = (c) => S.saved.findIndex((x) => same(x, c));
  const titleOf = (c) => KINDS[c.k].name;
  const fileOf = (c) => M.safeName(`${titleOf(c)}${KINDS[c.k].own ? '' : ` #${c.s}`}${Object.keys(c.p).length || c.n ? ' (edited)' : ''}`);

  // ------------------------------------------------------------------ the page
  let plain = false, lone = ''; // the default is being heard, next to what was made of it; or only this part
  let el, list, side, stack = null, Q = { f: '', q: '' }, said = [], turn = 0, waitFor = '', shown = '';
  const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  /** The song effects would be added to: the one in Create, or else the one that is loaded. */
  const songNow = () => MG.studio.track || now.track;
  const pad = (c, i, own) => { const x = desk.peek(specOf(c)), k = KINDS[c.k], loop = k.loop; return `<div class="fx" data-k="${c.k}"${own ? ` data-own="${i}"` : ''}><button class="fx-b" aria-label="Play ${esc(k.name)}. ${esc(k.say)}">${wave(c.k, x)}<i class="fx-at"></i><b>${esc(k.name)}${own && (!k.own || edited(c)) ? ` <em>${k.own ? 'changed' : `#${c.s}${edited(c) ? ', changed' : ''}`}</em>` : ''}</b><small>${esc(k.say.replace(/\. Loops$/, ''))}</small></button>${loop ? `<span class="fx-loop" title="It repeats without a seam">${icon('loop')}</span>` : ''}${k.own ? '' : `<button class="ib fx-d" data-dice tabindex="-1" aria-label="New version of ${esc(k.name)}" title="New version (V)">${icon('dice')}</button>`}</div>`; };
  /** Words that were typed look in everything, but when “My sounds” is chosen only in those. They are kept on the way there, and from there to everything. */
  const keeps = (to, from) => (to === 'own' ? from !== 'own' : to === '' && from === 'own'), HINT = ['Find an effect, like “deep boom” or “whoosh”', 'Search my sounds'];
  function drawList() {
    const f = Q.f, q = Q.q.trim(), own = f === 'own'; said = [];
    $$('.fx-cats button', el).forEach((b) => b.setAttribute('aria-pressed', (own || !q) && b.dataset.f === f)); count(); const box = $('#fxq', el); box.placeholder = HINT[+own]; box.setAttribute('aria-label', own ? 'Search my sounds' : 'Find an effect');
    if (q && !own) {
      const r = find(q), more = MG.own ? MG.own.found(q) : ''; said = r.said;
      list.innerHTML = r.list.length || more ? (!r.list.length ? '' : `<section class="fx-s"><div class="sec-h"><h2>${r.list.length} ${r.list.length === 1 ? 'effect' : 'effects'}</h2>${said.length ? '<p>Set up the way you describe it</p>' : ''}</div><div class="fx-g">${r.list.map((k) => pad(current(k), 0)).join('')}</div></section>`) + more : `<div class="none big"><h2>Nothing by that name yet</h2><p>Try what it does, like “hit”, “rise” or “stop”, or where it happens, like “rain” or “phone”.</p><button class="btn" data-all>Show all effects</button></div>`;
    } else if (own) list.innerHTML = MG.own.page(q, q ? find(q).list.length : 0);
    else if (f === 'saved') {
      const own = S.stacks.length ? `<section class="fx-s"><div class="sec-h"><h2>Stacks</h2><p>${S.stacks.length} ${S.stacks.length === 1 ? 'stack' : 'stacks'}</p></div><div class="fx-g">${S.stacks.map((x, i) => `<div class="fx" data-stack="${i}"><button class="fx-b" aria-label="Open ${esc(STACK.nameOf(x))}">${wave('', x.look || BLANK)}<b>${esc(STACK.nameOf(x))}</b><small>${x.clips.length} ${x.clips.length === 1 ? 'effect' : 'effects'}${x.sec ? `, ${seconds(x.sec)}` : ''}</small></button><button class="ib fx-d" data-stackout aria-label="Delete ${esc(STACK.nameOf(x))}" title="Delete">${icon('trash')}</button></div>`).join('')}</div></section>` : '';
      list.innerHTML = own || S.saved.length ? own + (!S.saved.length ? '' : `<section class="fx-s"><div class="sec-h"><h2>${own ? 'Effects' : 'Saved'}</h2><p>${S.saved.length} ${S.saved.length === 1 ? 'effect' : 'effects'}</p><button class="btn slim" data-dlall>${icon('download')}Download all</button></div><div class="fx-g">${S.saved.map((c, i) => pad(c, i, true)).join('')}</div></section>`) : `<div class="none big"><h2>Nothing saved yet</h2><p>Press the heart next to an effect to keep that exact version here. Stacks you save are here too.</p><button class="btn" data-all>Show all effects</button></div>`;
    } else list.innerHTML = FAMILIES.filter((x) => !f || x.id === f || (ALSO[f] || []).includes(x.id)).map((x) => `<section class="fx-s" id="fx-${x.id}"><div class="sec-h"><h2>${esc(x.name)}</h2><p>${SAY[x.id]}</p></div><div class="fx-g">${x.kinds.map((k) => ((PARTS[x.id] || {})[k] ? `<h3>${PARTS[x.id][k]}</h3>` : '') + pad(current(k), 0)).join('')}</div></section>`).join('');
    marks();
  }
  const BLANK = '0'.repeat(FX.PICTURE);
  const padOf = (k) => $(`.fx[data-k="${k}"]:not([data-own])`, list);
  /** Shows which pad is chosen and which one is heard. */
  function marks() {
    const cur = current(S.k), at = Q.f === 'saved' && !Q.q ? savedAt(cur) : -1, off = !!onStack();
    $$('.fx', list).forEach((p) => { p.classList.toggle('on', off ? false : p.dataset.stack != null ? S.stacks[+p.dataset.stack].id === S.stack.id && stack.size > 0 : p.dataset.own != null ? +p.dataset.own === at : p.dataset.k === S.k); p.classList.toggle('busy', waitFor === S.k && p.classList.contains('on')); });
  }
  function repad(k) { const p = padOf(k); if (!p) return; const c = current(k), x = desk.peek(specOf(c)), w = $('.fxw', p); if (x || c.s === FIRST) w.outerHTML = wave(k, x); }

  /** The chosen effect with its controls: one of the list, or one of the stack. all: draw the panel anew, for another one. */
  function drawSide(all) {
    const own = onStack(), was = target(), c = plain ? bare(was) : was, kind = KINDS[c.k], x = desk.peek(specOf(c)), f = facts(c.k), song = songNow(), t = own ? own.v : madeOf(c.k).t, id = idNow();
    if (all || shown !== id) {
      shown = id; side.made = null;
      const put = MG.host ? `<button class="btn main" data-a="put" title="Its key moment lands exactly on the playhead">${icon('timeline')}<span>Put at the playhead</span></button>` : '', files = `<button class="btn sq" data-a="files" aria-label="Download" title="Download">${icon('download')}</button>`, stackIt = `<button class="btn${MG.host ? '' : ' main'}" data-a="stack" title="Put it together with other effects, as one sound">${icon('stack')}<span>Add to stack</span></button><button class="btn" data-a="add">${icon('plus')}<span>Song</span></button>`;
      side.innerHTML = `<div class="fxp-h"><div><h2>${esc(kind.name)}</h2><p>${esc(kind.say)}</p></div>${own ? `<button class="ib" data-a="done" aria-label="Back to the list" title="Back to the list (Esc)">${icon('close')}</button>` : '<button class="ib" data-a="heart"></button>'}<button class="ib fxp-up" data-a="up" aria-label="Controls" aria-expanded="false">${icon('edit')}</button></div>
        ${stage.html(kind, word())}
        <div class="fxp-w"><button data-a="play" aria-label="Play"><span class="w0"></span><span class="w1"></span><i class="fx-at"></i></button>${LINES}</div>
        <div class="fxp-r"><button class="playb" data-a="play" aria-label="Play"></button><button class="ib" data-a="loop" aria-label="Loop"></button><button class="btn" data-a="new" title="${kind.own ? 'Another one like it, from your folder' : 'The same effect, made differently'} (V)">${icon('dice')}${kind.own ? 'Another one' : 'New version'}</button><button class="btn" data-w="back" aria-pressed="false" title="Play it backwards (R)">${icon('back')}Reverse</button></div>
        <p class="fxp-t"></p>
        <div class="fxp-b"><div class="fxp-q"><button class="btn sq" data-a="loop" aria-label="Loop"></button><button class="btn" data-a="new">${icon('dice')}${kind.own ? 'Another one' : 'New version'}</button><button class="btn" data-w="back" aria-pressed="false">${icon('back')}Reverse</button></div><div class="fxp-v" role="group" aria-label="Versions you tried" hidden></div>
          ${own ? '<div class="ctl fxp-lv"><div class="ctl-h"><label for="fxplv">Volume in the stack</label><span class="v"></span></div><input type="range" id="fxplv" min="0" max="120" step="5"></div>' : ''}
          ${dials(c, own && kind.loop ? ['n'] : [])}
          ${kind.move ? '<label class="ctl fxp-key"><span class="lab">Word shown</span><input class="field fxp-word" maxlength="24" placeholder="Your word" autocomplete="off" spellcheck="false"></label>' : ''}
          ${f.keyed ? '<label class="ctl fxp-key"><span class="lab">Key</span><select class="field"></select></label>' : ''}
          <label class="check"><input type="checkbox" class="fxp-ph"><i></i><span>Hear it on a phone speaker<small>Only for listening. Downloads stay full</small></span></label></div>
        <div class="fxp-f">${own ? `<button class="btn" data-a="twice" title="Put it in the stack once more">${icon('plus')}<span>Duplicate</span></button><button class="btn" data-a="drop" title="Take it off the stack (Delete)">${icon('trash')}<span>Remove</span></button>` : MG.host ? put + files + stackIt : stackIt + files}</div>`;
      side.classList.toggle('moves', !!kind.move); side.classList.toggle('two', !own && !!MG.host); if (kind.move) $('.fxp-word', side).value = S.word;
    }
    for (const w of ['.w0', '.w1']) $(w, side).innerHTML = wave(c.k, x, 292);
    const left = own && !plain && (own.a || own.z) ? MG.fxSong.heard(own, x) : null; side.classList.toggle('cropped', !!left); if (left) { side.style.setProperty('--ca', (left.a / left.all) * 100 + '%'); side.style.setProperty('--cz', (left.z / left.all) * 100 + '%'); }
    $('.fxp-t', side).innerHTML = `${kind.own ? '' : `<b>#${c.s}</b>`}${x ? ' ' + seconds(x.sec) : ''}${left ? `, cropped to ${seconds(left.sec)} <button data-a="uncrop">Bring it all back</button>` : ''}${kind.loop ? ' · loops' : ''}${kind.own && MG.own.lost.has(c.k) ? ' · its file can’t be found' : plain || !edited(c) ? (kind.own ? ' · your own sound' : ' · default') : c.p.back ? ' · reversed' : ' · changed'}`;
    if (own) {
      $('.fxp-h p', side).textContent = `In your stack, ${kind.loop ? 'from ' : ''}${stack.where(own.t)}`;
      const r = $('#fxplv', side); if (!r.matches(':active')) r.value = own.g; r.style.setProperty('--p', (r.value / 120) * 100 + '%'); $('.fxp-lv .v', side).textContent = r.value + '%';
    } else { const h = $('[data-a=heart]', side), saved = savedAt(c) >= 0; h.innerHTML = icon(saved ? 'hearted' : 'heart'); h.setAttribute('aria-pressed', saved); h.setAttribute('aria-label', saved ? 'Remove from your saved effects' : 'Save this version'); h.title = saved ? 'Saved' : 'Save this version'; }
    const v = $('.fxp-v', side); v.hidden = t.length < 2; v.innerHTML = t.length < 2 ? '' : '<span>Tried</span>' + t.map((s) => `<button data-s="${s}" aria-pressed="${s === c.s}">#${s}</button>`).join('') + '<button class="x" data-a="clear" title="Forget the others and keep the one you’re on">Clear</button>';
    paintDials(side, was, plain ? undefined : x || null); side.classList.toggle('plain', plain);
    const key = $('.fxp-key select', side);
    if (key) { const at = own ? own.r != null && { r: own.r, m: own.m } : S.key, song2 = song && MG.T.NOTE_NAMES.indexOf(song.key), opt = (r, m, l) => `<option value="${r}${m ? 'm' : ''}"${at && at.r === r && at.m === m ? ' selected' : ''}>${l}</option>`; key.innerHTML = `<option value="">${own && S.stack.tune ? 'Like the stack' : 'Any'}</option>` + (song2 >= 0 && song ? `<optgroup label="Like your song">${opt(song2, !!song.minor, song.keyName)}</optgroup>` : '') + `<optgroup label="Other keys">${NOTES.map((n, r) => opt(r, false, n + ' major') + opt(r, true, n + ' minor')).join('')}</optgroup>`; }
    $('.fxp-ph', side).checked = S.phone; $('[data-a=up]', side).setAttribute('aria-expanded', S.up); el.classList.toggle('up', S.up);
    const add = $('[data-a=add]', side); if (add) { add.disabled = !song; add.title = song ? `Add to ${song.name}, in Create` : 'Make a song first, or play one'; add.setAttribute('aria-label', song ? `Add to ${song.name}` : 'Add to a song'); }
    loopState(); state();
  }
  /** Whether this kind of effect starts over at its end: rain does, a boom only if somebody wants it to. */
  const loops = (k) => (KINDS[k].loop ? !S.once : S.loop);
  function setLoop(on, k) { if (k && KINDS[k].loop) S.once = !on; else S.loop = on; keep(); const p = desk.now(); if (p) desk.loop(p.key === 'stack' ? S.loop : loops(target().k)); loopState(); stack.marks(); }
  function loopState() { const on = loops(target().k); $$('[data-a=loop]', side).forEach((b) => { if (!b.innerHTML) b.innerHTML = icon('loop'); b.setAttribute('aria-pressed', on); b.title = on ? 'Looping. Press to play it once (L)' : 'Loop (L)'; }); }
  function state() {
    const p = desk.now(); if (!p && !waitFor && (plain || lone)) { const was = plain; plain = false; lone = ''; paintLone(side, ''); if (was) { drawSide(); return; } }
    const mine = p && p.key === 'page', b = $('.fxp-r .playb', side); if (!b) return;
    const wait = waitFor === idNow(), html = wait ? '<span class="spin"></span>' : icon(mine ? 'stop' : 'play'), say = wait ? 'wait' : mine ? 'stop' : 'play';
    if (b.dataset.say !== say) { b.dataset.say = say; b.innerHTML = html; b.setAttribute('aria-label', mine ? 'Stop' : 'Play'); }
    marks(); ui.poke();
  }
  function frame() {
    if (!el || el.hidden) return;
    const p = desk.now(), mine = p && p.key === 'page', at = mine ? (p.x.whole ? (p.x.a + p.p * p.x.sec) / p.x.whole.sec : p.p) * 100 + '%' : '0%';
    if (!pull || !pull.moved) { side.style.setProperty('--at', at); side.classList.toggle('play', !!mine); }
    const screen = $('.fxp-m', side); if (screen) { if (mine) stage.show(screen, word(), p.x.whole || p.x, (p.x.a || 0) + p.p * p.x.sec); else stage.rest(screen, word()); }
    $$('.fx', list).forEach((x) => { const on = mine && x.classList.contains('on'); if (on || x.classList.contains('play')) { x.classList.toggle('play', !!on); x.style.setProperty('--at', at); } });
    if (mine) ui.poke();
  }

  let pull = null, pulled = -1e3; const from = (at) => hear(null, plain, lone, at < 0.03 ? 0 : Math.min(0.97, at));
  /** Makes the chosen effect if need be, and plays it. k: this one of the list instead. asIs: its default. part: only this part of it. at: how far into it to begin, from 0 to 1. */
  async function hear(k, asIs = false, part = '', at = 0) {
    if (k && (k !== S.k || onStack())) { S.k = k; stack.choose(-1, true); keep(); }
    const me = ++turn, was = plain, id = idNow(), own = onStack(); now.player.unlock(); plain = asIs; lone = part; paintLone(side, part); if (own) stack.alone = true;
    if (now.player.playing) now.player.pause();
    const c = target(), spec = specOf(asIs ? bare(c) : c); waitFor = id;
    if (shown !== id) drawSide(true); else if (was !== asIs) drawSide(); state();
    try {
      let x = await desk.get(spec); if (me !== turn) return; if (part && x) { x = await desk.get(Object.assign({}, spec, { only: part, gain: x.gain })); if (me !== turn) return; }
      const y = own && !asIs ? MG.fxSong.cut(x, own) : x, begin = x ? at * x.sec - ((y.whole && y.a) || 0) : 0; // in the stack it is heard as it is there: cropped
      if (x) desk.play(y, { phone: S.phone, key: 'page', loop: loops(c.k), from: begin > 0 && begin < y.sec ? begin : 0, gain: own ? Math.min(1, Math.pow(own.g / 100, 2)) : 1 }); waitFor = ''; if (x) { if (own) stack.draw(); else if (!asIs && !part) repad(S.k); drawSide(); }
    } catch (e) { if (me !== turn) return; waitFor = lone = ''; paintLone(side, ''); state(); console.error(e); ui.toast(navigator.onLine === false ? 'You’re offline, and the recordings for this effect aren’t on this device yet.' : 'That effect could not be made. Check your connection and try again.'); }
  }
  const quiet = () => { turn++; waitFor = lone = ''; plain = false; paintLone(side, ''); desk.stop(); state(); };
  const sounding = () => { const p = desk.now(); return (p && p.key === 'page') || waitFor === idNow(); };
  const press = (k) => { if ((!k || (k === S.k && !onStack())) && sounding()) quiet(); else hear(k); };
  /** Changes what the panel shows and plays it again. done: false while a slider is still in the hand. */
  function alter(x, done = true) { if (onStack()) { stack.change(x, done); return; } change(S.k, x); if (done) { drawSide(); hear(); } }
  function fresh(k) {
    if (k) stack.choose(-1, true); const own = onStack(), at = own ? own.k : k || S.k; if (KINDS[at].own) { const to = MG.own.next(at); if (own) stack.change({ k: to, a: 0, z: 0 }, true); else { hear(to); const p = padOf(to); if (p) p.scrollIntoView({ block: 'nearest' }); } return; } // a recording has no other versions: another one like it
    const m = own || madeOf(k || S.k), s = 1 + Math.floor(Math.random() * 46654), had = own ? own.v : m.t, t = (had.length ? had : [m.s]).filter((x) => x !== s).concat(s).slice(-8);
    if (own) { stack.change({ s, v: t }, true); return; } change(k || S.k, { s, t }); if (shown === (k || S.k)) drawSide(); hear(k);
  }
  /** Empties the list of versions that were tried. The one that is chosen stays. */
  function clear() {
    if (onStack()) { stack.change({ v: [] }, false); drawSide(); ui.toast('Cleared the versions you tried', { act: { label: 'Undo', fn: () => stack.undo() } }); return; }
    const k = S.k, t = madeOf(k).t; change(k, { t: [] }); drawSide();
    ui.toast('Cleared the versions you tried', { act: { label: 'Undo', fn: () => { change(k, { t: t.concat(madeOf(k).t.filter((s) => !t.includes(s))).slice(-8) }); if (shown === k) drawSide(); } } });
  }
  /** What the search words ask for, on the pad that was pressed: only where nothing was set by hand. Whether anything was. */
  function asked(k) {
    const how = Object.assign({}, ...said.filter((w) => !HOW[w].off && !hits(k, w)).map((w) => (HOW[w].way ? wayOf(HOW[w].way, k) || {} : HOW[w]))), has = (desk.peek(specOf(current(k))) || facts(k)).parts, off = said.map((w) => HOW[w].off).filter((p) => p && has.includes(p)); if ((!Object.keys(how).length && !off.length) || edited(current(k))) return false; // what it is anyway needs no setting
    const kind = KINDS[k], p = {}; let n = null; if (off.length && off.length < has.length) p.mix = writeMix(Object.fromEntries(off.map((x) => [x, 0])));
    for (const id in how) if (id === 'n') { if (facts(k).long) n = M.clamp(kind.sec[1] * how.n, kind.sec[0], kind.sec[2]); } else if (kind.knobs.includes(id) || (id in FORM && (!kind.loop || LOOPS.includes(id)))) p[id] = how[id];
    if (!n && !Object.keys(p).length) return false; change(k, { n, p }); return true;
  }
  /** Everything as it was made. The version stays. */
  function reset() {
    if (onStack()) { stack.change(Object.assign({ p: {} }, KINDS[onStack().k].loop ? {} : { n: null }), true); ui.toast('Back to the default', { act: { label: 'Undo', fn: () => stack.undo() } }); return; }
    const k = S.k, { n, p } = madeOf(k); change(k, { n: null, p: {} }); drawSide(); hear();
    ui.toast('Back to the default', { act: { label: 'Undo', fn: () => { change(k, { n, p }); if (S.k === k && !onStack()) { drawSide(); hear(); } } } });
  }
  function save() {
    const c = current(S.k), i = savedAt(c);
    if (i >= 0) { const was = S.saved.splice(i, 1)[0]; ui.toast('Removed from your saved effects', { act: { label: 'Undo', fn: () => { S.saved.splice(i, 0, was); keep(); drawSide(); if (Q.f === 'saved') drawList(); count(); } } }); } else { S.saved.unshift(Object.assign(one(c), { r: c.root == null ? null : c.root, m: !!c.minor })); if (S.saved.length > 300) S.saved.pop(); ui.toast('Saved. It’s under Saved, at the top of this page'); }
    keep(); drawSide(); count(); if (Q.f === 'saved' && !Q.q) drawList();
  }
  const count = () => { $('.fx-cats [data-f=saved] small', el).textContent = S.saved.length + S.stacks.length || ''; };
  async function file(kind, c = current(S.k)) {
    const x = await desk.get(specOf(c)); return { name: fileOf(c) + (kind === 'studio' ? ' 24-bit 48k' : '') + '.wav', blob: await (kind === 'studio' ? MG.encodeStudioWav(x.buf) : MG.encodeWav(x.buf)) };
  }
  async function download(kind, toApp) {
    try { const f = await file(kind); if (toApp) await ui.share([f], titleOf(current(S.k))); else ui.toast(`Saved to ${await M.saveFiles([f])}`); } catch (e) { if (e.name !== 'AbortError') { console.error(e); ui.toast('That didn’t work. Check your connection and try again.'); } }
  }
  /** For another program: the finished file, and where in it the key moment is. */
  const forHost = () => { const c = current(S.k), k = KINDS[c.k]; quiet(); return { name: titleOf(c), own: k.own && !edited(c) ? c.k : '', make: async () => { const x = await desk.get(specOf(c)); return { file: await file('studio', c), lead: k.loop ? 0 : x.lead || 0 }; } }; };
  async function downloadAll() {
    const m = ui.toast(`Making 1 of ${S.saved.length}`, { stay: true });
    try { const out = [], names = new Set(); for (const [i, c] of S.saved.entries()) { m.set(`Making ${i + 1} of ${S.saved.length}`, i / S.saved.length); const f = await file('wav', c); if (names.has(f.name)) f.name = f.name.replace('.wav', ` ${i + 1}.wav`); names.add(f.name); out.push(f); } const where = await M.saveFiles(out); m.done(`${out.length} ${out.length === 1 ? 'file' : 'files'} saved to ${where}`); } catch (e) { if (e.name !== 'AbortError') console.error(e); m.done('That didn’t work. Check your connection and try again.'); }
  }
  /** Puts the chosen effect on the song in Create. */
  function add() { const song = songNow(); if (!song) return; const { k, s, n, p } = current(S.k); quiet(); MG.studio.addFx(song, { k, s, n, p }); }

  /** Asks which effect, in a window. o: {title, say, ok, song (for its key), at (second), k (the one that is there), pick(effect)} */
  function pick(o) {
    const d = ui.dialog(`<div class="pk-h"><div><h2>${esc(o.title)}</h2><p>${esc(o.say)}</p></div><input class="field" type="search" placeholder="Find an effect" aria-label="Find an effect" autocomplete="off" spellcheck="false"></div><div class="fx-cats"><button data-f="">All</button><button data-f="saved">${icon('heart')}Saved<small></small></button>${MG.own ? MG.own.chip : ''}${FAMILIES.map((f) => `<button data-f="${f.id}">${esc(f.name)}</button>`).join('')}</div><div class="fxk-g"></div><div class="fxk-f"><p></p><button class="btn" data-dice disabled>${icon('dice')}New version</button><button class="btn main" data-ok disabled>${esc(o.ok)}</button></div>`, { cls: 'picker fxk', onClose: () => { off = true; ui.painters.delete(tick); if (desk.now() && desk.now().key === 'pick') desk.stop(); } });
    let f = '', c = null, off = false, me = 0, kept = pick.f || '', most = 60; const box = $('.fxk-g', d), field = $('.field', d);
    const spec = (x) => MG.fxSong.specOf(Object.assign({ t: o.at }, x), o.song);
    const draw = () => {
      const q = field.value.trim(), own = f === 'own'; $$('.fx-cats button', d).forEach((b) => b.setAttribute('aria-pressed', (own || !q) && b.dataset.f === f)); field.placeholder = own ? 'Search my sounds' : 'Find an effect'; field.setAttribute('aria-label', field.placeholder); $('.fx-cats small', d).textContent = S.saved.length || '';
      const mine = MG.own && (q || own) ? MG.own.find(q).map((k) => one(current(k))) : [], ours = q ? find(q).list : [], l = own ? mine.slice(0, most) : q ? ours.map((k) => one(current(k))).concat(mine.slice(0, most)) : f === 'saved' ? S.saved : FAMILIES.filter((x) => !f || x.id === f).flatMap((x) => x.kinds.map((k) => one(current(k))));
      draw.list = l; box.innerHTML = l.length ? l.map((x, i) => `<button class="fx fx-b" data-i="${i}" aria-label="${esc(KINDS[x.k].name)}. ${esc(KINDS[x.k].say)}">${wave(x.k, desk.peek(spec(x)))}<i class="fx-at"></i><b>${esc(KINDS[x.k].name)}</b><small>${esc(KINDS[x.k].say.replace(/\. Loops$/, ''))}</small></button>`).join('') + (mine.length > most ? '<button class="btn" data-more>Show more</button>' : '') : `<p class="none">${own && q && MG.own.list().length ? `None of your sounds is called “${esc(q)}”.` : f === 'saved' && !q ? 'Nothing saved yet. Press the heart next to an effect on the Effects page.' : own ? 'No sounds of yours yet. Choose a folder under My sounds on the Effects page.' : 'Nothing by that name yet. Try what it does, like “hit” or “rise”.'}</p>`;
      if (own && ours.length) box.insertAdjacentHTML('beforeend', `<button class="btn fx-else" data-f="">${icon('search')}Show ${ours.length} from BGM Studio</button>`);
      if (!draw.stay) box.scrollTop = 0; mark();
    };
    const mark = () => { $$('.fx', box).forEach((b) => b.classList.toggle('on', !!c && draw.list[+b.dataset.i] === c.from)); $('.fxk-f p', d).innerHTML = c ? `<b>${esc(KINDS[c.k].name)}</b>${KINDS[c.k].own ? '' : ` #${c.s}`}` : 'Press one to hear it'; $('[data-ok]', d).disabled = $('[data-dice]', d).disabled = !c; if (c && KINDS[c.k].own) $('[data-dice]', d).disabled = true; };
    const tick = () => { const p = desk.now(), mine = p && p.key === 'pick'; $$('.fx', box).forEach((b) => { const on = !!mine && b.classList.contains('on'); b.classList.toggle('play', on); b.style.setProperty('--at', on ? p.p * 100 + '%' : '0%'); }); if (mine) ui.poke(); };
    async function hearIt() { const mine = ++me; now.player.unlock(); if (now.player.playing) now.player.pause(); try { const x = await desk.get(spec(c)); if (x && mine === me && !off) { desk.play(x, { key: 'pick' }); const w = $('.fx.on .fxw', box); if (w) w.outerHTML = wave(c.k, x); ui.poke(); } } catch (e) { console.error(e); if (mine === me) ui.toast('That effect could not be made. Check your connection and try again.'); } }
    const done = () => { if (!c) return; const { k, s, n, p } = c; d.close(); o.pick({ k, s, n, p }); };
    if (kept === 'saved' ? S.saved.length : kept === 'own' ? !!MG.own : FAMILIES.some((x) => x.id === kept)) f = kept; if (o.k) f = KINDS[o.k].own ? 'own' : KINDS[o.k].family;
    ui.painters.add(tick); draw(); if (!M.TOUCH) field.focus();
    const on = $('.fx-cats [aria-pressed=true]', d); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
    field.addEventListener('input', () => { most = 60; draw(); }); field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && draw.list.length) { e.preventDefault(); $('.fx', box).click(); } });
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if ('more' in b.dataset) { most += 120; draw.stay = true; draw(); draw.stay = false; } else if (b.dataset.f != null) { if (!keeps(b.dataset.f, f)) field.value = ''; f = pick.f = b.dataset.f; most = 60; draw(); } else if (b.dataset.i != null) { const x = draw.list[+b.dataset.i]; c = Object.assign({}, x, { from: x }); mark(); hearIt(); } else if ('dice' in b.dataset) { c.s = 1 + Math.floor(Math.random() * 46654); mark(); hearIt(); } else if ('ok' in b.dataset) done();
    });
    box.addEventListener('dblclick', (e) => { if (e.target.closest('.fx')) done(); });
    let over = 0; box.addEventListener('pointerover', (e) => { const b = e.pointerType === 'mouse' && e.target.closest('.fx'); if (!b) return; clearTimeout(over); over = setTimeout(() => { const x = draw.list[+b.dataset.i]; if (x && !off) desk.get(spec(x), { soon: true }).catch(() => {}); }, 90); });
  }

  const path = (q) => { const s = new URLSearchParams(); if (q.f) s.set('f', q.f); if (q.q) s.set('q', q.q); const t = s.toString(); return 'effects' + (t ? '?' + t : ''); };
  function init(box) {
    el = box; restore();
    el.innerHTML = `<div class="fx-l" data-scroll><div class="wrap"><div class="fx-top"><h1>Sound effects</h1><p>${FAMILIES.reduce((n, f) => n + f.kinds.length, 0)} effects, each in more than 46,000 versions, made on your device.</p></div>
        <div class="find">${icon('search')}<input id="fxq" type="search" placeholder="Find an effect, like “deep boom” or “whoosh”" aria-label="Find an effect" autocomplete="off" spellcheck="false"><button class="ib" data-clear aria-label="Clear" hidden>${icon('close')}</button></div>
        <div class="fx-cats" role="group" aria-label="Kinds of effects"><button data-f="">All</button><button data-f="saved">${icon('heart')}Saved<small></small></button>${MG.own ? MG.own.chip : ''}${FAMILIES.map((f) => `<button data-f="${f.id}">${esc(f.name)}</button>`).join('')}</div>
        <div class="fx-list"></div></div></div><aside class="fxp" aria-label="The chosen effect"></aside>`;
    list = $('.fx-list', el); side = $('.fxp', el);
    stack = STACK.area({ get state() { return S; }, get loop() { return S.loop; }, setLoop: (on) => setLoop(on), keep, wave, songNow, hear: () => hear(), onSel: () => { if (plain || lone) quiet(); drawSide(); marks(); }, onSaved: () => { count(); if (Q.f === 'saved' && !Q.q) drawList(); } }); side.before(stack.el); stack.draw();
    const q = $('#fxq', el); let t = 0, over = 0;
    const search = () => { clearTimeout(t); ui.go(path({ f: q.value.trim() && Q.f !== 'own' ? '' : Q.f, q: q.value.trim() }), { replace: true }); };
    q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(search, 160); }); q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { search(); if (M.TOUCH) q.blur(); } });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const p = b.closest('.fx'), d = b.dataset;
      if (stack.el.contains(b)) return; // it looks after itself (fx-stack.js)
      if (MG.own && MG.own.click(b)) return;
      if (p && p.dataset.stack != null) { const i = +p.dataset.stack, x = S.stacks[i]; if ('stackout' in d) { S.stacks.splice(i, 1); keep(); drawList(); stack.draw(); ui.toast(`Deleted ${STACK.nameOf(x)}`, { act: { label: 'Undo', fn: () => { S.stacks.splice(i, 0, x); keep(); stack.draw(); if (Q.f === 'saved') drawList(); count(); } } }); } else stack.load(x); return; }
      if (p) {
        const k = p.dataset.k; if (p.dataset.own != null) { const c = S.saved[+p.dataset.own]; if (!same(c, current(k))) { quiet(); stack.choose(-1, true); change(k, { s: c.s, n: c.n, p: c.p }); if (c.r != null) S.key = { r: c.r, m: c.m }; else if (facts(k).keyed) S.key = null; S.k = k; shown = ''; } }
        if ('dice' in d) fresh(k); else if (asked(k)) hear(k); else press(k);
      } else if (d.f != null) ui.go(path({ f: d.f, q: keeps(d.f, Q.f) ? Q.q : '' }), { top: true }); else if ('all' in d || 'clear' in d) { ui.go(path({ f: 'clear' in d && Q.f === 'own' ? 'own' : '', q: '' }), { top: true }); if ('clear' in d) q.focus(); } else if ('dlall' in d) downloadAll();
      else if (d.s) alter({ s: +d.s }); else if (d.a === 'play' && b.closest('.fxp-w') && e.detail) { if (e.timeStamp - pulled < 60) return; const r = b.getBoundingClientRect(); from((e.clientX - r.left) / r.width); } else if (d.a === 'play') press(); else if (d.a === 'loop') setLoop(!loops(target().k), target().k); else if (d.a === 'done') stack.choose(-1); else if (d.a === 'uncrop') stack.change({ a: 0, z: 0 }, true); else if (d.a === 'twice') stack.twice(); else if (d.a === 'drop') stack.remove(); else if (d.a === 'stack') { quiet(); stack.add(Object.assign(one(current(S.k)), S.key && facts(S.k).keyed ? S.key : {})); } else if (d.a === 'new') fresh(); else if (d.a === 'heart') save(); else if (d.a === 'clear') clear(); else if (d.a === 'add') add(); else if (d.a === 'put') MG.host.putEffect(forHost()); else if (d.a === 'up') { S.up = !S.up; keep(); drawSide(); }
      else if (d.a === 'files') ui.menu(b, [...(MG.host ? [...MG.host.effectActions(forHost), 'Save as a file'] : []), { label: 'WAV', hint: 'Ready for any editor', icon: 'download', act: () => download('wav') }, { label: 'Studio WAV', hint: '24-bit, 48 kHz', icon: 'video', act: () => download('studio') }, ui.canShare && { label: 'Share…', hint: 'Send it to another app', icon: 'share', act: () => download('wav', true) }], { label: MG.host ? 'Add to timeline' : 'Download', end: true });
    });
    // the mouse rests on a pad: have it ready
    list.addEventListener('pointerover', (e) => { const p = e.pointerType === 'mouse' && e.target.closest('.fx[data-k]'); if (!p) return; clearTimeout(over); over = setTimeout(() => { const c = p.dataset.own != null ? S.saved[+p.dataset.own] : current(p.dataset.k); if (c) desk.get(specOf(c), { soon: true }).catch(() => {}); }, 90); });
    list.addEventListener('pointerleave', () => clearTimeout(over));
    list.addEventListener('keydown', (e) => { // the arrow keys go from pad to pad
      const b = e.target.closest('.fx-b'), all = $$('.fx-b', list), i = all.indexOf(b); if (!b || !/^Arrow/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
      let to = { ArrowLeft: all[i - 1], ArrowRight: all[i + 1] }[e.key];
      if (/Up|Down/.test(e.key)) { const r = b.getBoundingClientRect(), dir = e.key === 'ArrowDown' ? 1 : -1; let best = Infinity; for (const x of all) { const q2 = x.getBoundingClientRect(), dy = (q2.top - r.top) * dir; if (dy < 4) continue; const far = dy * 10 + Math.abs(q2.left - r.left); if (far < best) { best = far; to = x; } } }
      e.preventDefault(); e.stopPropagation(); if (to) { to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest' }); }
    });
    let late = 0;
    bindDials(side, target, (x, done) => { alter(x, done); clearTimeout(late); if (!done) late = setTimeout(() => desk.get(specOf(target()), { soon: true }).catch(() => {}), 160); }, { plain: () => (plain ? quiet() : hear(null, true)), reset, lone: (p) => (lone === p ? quiet() : hear(null, false, p)) }); // while the slider moves, it is already being made
    side.addEventListener('input', (e) => { if (e.target.id === 'fxplv') { stack.change({ g: +e.target.value }, false); drawSide(); return; } if (!e.target.matches('.fxp-word')) return; S.word = e.target.value.trimStart().slice(0, 24); keep(); const m = $('.fxp-m', side); if (m) m.outerHTML = stage.html(KINDS[target().k], word()); });
    side.addEventListener('change', (e) => {
      if (e.target.id === 'fxplv') { stack.change({ g: +e.target.value }, true); return; }
      if (e.target.matches('.fxp-ph')) { S.phone = e.target.checked; keep(); hear(); } else if (e.target.matches('.fxp-key select')) { const v = e.target.value; if (onStack()) { alter({ r: v ? parseInt(v, 10) : null, m: v.endsWith('m') }); return; } S.key = v ? { r: parseInt(v, 10), m: v.endsWith('m') } : null; keep(); hear(); }
    });
    desk.on(state); ui.painters.add(frame);
    // the line over the waveform can be pulled to another place, and it plays from there
    const onWave = (e) => e.target.closest('.fxp-w > button'), along = (e) => { const r = pull.b.getBoundingClientRect(); return M.clamp((e.clientX - r.left) / r.width, 0, 1); };
    side.addEventListener('pointerdown', (e) => { const b = onWave(e); if (b && !e.button) pull = { b, x: e.clientX, moved: false }; });
    side.addEventListener('pointermove', (e) => { if (!pull || (!pull.moved && Math.abs(e.clientX - pull.x) < 4)) return; if (!pull.moved) { pull.moved = true; pull.b.setPointerCapture(e.pointerId); side.classList.add('play'); } side.style.setProperty('--at', along(e) * 100 + '%'); });
    for (const n of ['pointerup', 'pointercancel']) side.addEventListener(n, (e) => { const p = pull; if (!p) return; const at = along(e); pull = null; if (!p.moved) return; if (n === 'pointercancel') { frame(); return; } pulled = e.timeStamp; from(at); });
    side.addEventListener('dblclick', (e) => { if (e.target.id === 'fxplv') stack.change({ g: 100 }, true); });
    now.on('track', () => { if (!el.hidden) drawSide(); });
    now.on('state', () => { const p = desk.now(); if (now.player.playing && p) desk.stop(); }); // the song or an effect, not both
  }
  function show(to, was) {
    const f = to.query.get('f') || '', q = to.query.get('q') || ''; Q = { f: f === 'saved' || (f === 'own' && MG.own) || FAMILIES.some((x) => x.id === f) ? f : '', q };
    const box = $('#fxq', el); if (document.activeElement !== box) box.value = q; $('[data-clear]', el).hidden = !q;
    drawList(); drawSide(!was || was.page !== 'effects'); stack.draw();
    const on = $('.fx-cats [aria-pressed=true]', el); if (on) { const r = on.parentNode; r.scrollLeft = on.offsetLeft - r.clientWidth / 2 + on.offsetWidth / 2; }
  }
  function key(e, k) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === 'z' || k === 'y')) { if (k === 'y' || e.shiftKey) stack.redo(); else stack.undo(); return true; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && k === 'd' && onStack()) { stack.twice(); return true; }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (k === 'l' && !now.player.playing) { if (stack.sounding) setLoop(!S.loop); else setLoop(!loops(target().k), target().k); return true; }
    if (e.code === 'Space') { const p = e.target.closest('.fx[data-k]'); if (p) { if (asked(p.dataset.k)) hear(p.dataset.k); else press(p.dataset.k); } else if (stack.sounding || (stack.size && (stack.el.contains(e.target) || onStack()) && !sounding())) stack.press(); else press(); return true; }
    if (e.key === 'Escape' && onStack()) { stack.choose(-1); return true; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && onStack()) { stack.remove(); return true; }
    if (k === 'v') { fresh(); return true; }
    if (k === 'r') { const p = Object.assign({}, target().p); if (p.back) delete p.back; else p.back = 1; alter({ p }); return true; }
    if (k === 's') { if (onStack()) stack.save(); else save(); return true; }
    if (k === '/') { $('#fxq', el).focus(); return true; }
    return false;
  }
  /** Saved effects and stacks, for a backup of the library; and back again. Returns how many are new here. */
  const backup = () => ({ saved: S.saved, stacks: S.stacks });
  function takeBack(b) {
    if (!b) return 0; let n = 0;
    for (const c of (Array.isArray(b.saved) ? b.saved : []).filter(okay)) { const x = Object.assign(one(c), { r: Number.isInteger(c.r) ? c.r : null, m: !!c.m }); if (savedAt(x) < 0 && S.saved.length < 300) { S.saved.push(x); n++; } }
    for (const x of bringStacks(b.stacks)) if (!S.stacks.some((y) => STACK.gist(y) === STACK.gist(x)) && S.stacks.length < STACKS) { if (S.stacks.some((y) => y.id === x.id)) x.id += 'b' + S.stacks.length; S.stacks.push(x); n++; }
    if (n) { keep(); count(); } return n;
  }
  /** The list anew, where it stands: something about the user's own sounds changed. */
  const redraw = () => { if (!el || el.hidden) return; if (Q.f === 'own' || Q.q) { const b = $('.fx-l', el), y = b.scrollTop; drawList(); b.scrollTop = y; } drawSide(); };
  MG.effects = { title: 'Sound effects', redraw, press: (k) => press(k), current: (k) => current(k), song: () => songNow(), get at() { return el && !el.hidden ? Q : null; }, init, backup, takeBack, show, key, pick, wave, find, dials, paintDials, paintLone, bindDials, seconds, SAY, pad, get saved() { return S.saved; } };
})();
