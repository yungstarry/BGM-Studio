/* A song from a picture: somebody shares a screenshot of a song in a player or an editor, and gets a new song that is built
   the same way. picture.js reads it; this dialog shows what was read next to the picture, lets people put it right, and
   hands the result to Create as a form (see GIVEN in forms.js). The picture stays on the device. */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, ui = MG.ui, F = MG.FORM, { esc, $, $$ } = ui, { icon } = MG, KEEP = 'bgm.picture.v1', PARTS = F.GROUPS;
  const NAMES = [['n', 'Intro'], ['V', 'Verse'], ['P', 'Build'], ['C', 'Chorus'], ['I', 'Instrumental'], ['B', 'Bridge'], ['b', 'Break'], ['Z', 'Pause'], ['O', 'Outro']], nameOf = (tag) => (NAMES.find((x) => x[0] === tag) || NAMES[1])[1];
  const LONG = 1295; // the longest song a form can describe, in seconds
  let d = null, D = null, pic = null, mark = null, run = 0;

  // ------------------------------------------------------------------ what was read, as something that can be changed
  /** From the reader's findings: {seconds, known (groups the picture shows), who (does anybody say who plays?), secs: [{tag, a, f, b, off, mine, sure}]} */
  function from(r) {
    const known = PARTS.filter((p) => r.lanes.some((l) => l.part === p)), top = Math.max(...r.secs.map((s) => s.m)) || 1, last = r.secs.length - 1;
    return {
      seconds: r.seconds != null ? Math.round(r.seconds) : null, read: r.seconds != null, named: r.lined, known, who: known.length > 0,
      secs: r.secs.map((s, i) => ({ tag: s.tag, a: s.a, f: Math.min(1, s.f / top), b: Math.min(1, (i === last && s.tag !== 'O' && s.b < s.f * 0.7 ? s.f : s.b) / top), off: s.off || [], mine: {}, sure: s.sure })), // a last chorus that rings out isn't a quiet one
    };
  }
  /** Is this group silent in this section? What the picture shows, or else what is usual: no tune in openings and instrumentals. */
  const silent = (s, p) => (s.mine[p] != null ? s.mine[p] : s.tag === 'Z' ? true : D.known.includes(p) ? s.off.includes(p) : p === 'melody' ? 'nIP'.includes(s.tag) : false);
  function formOf(length) {
    return F.pack({ seconds: M.clamp(Math.round(length), 5, LONG), secs: D.secs.map((s) => { const off = PARTS.filter((p) => silent(s, p)); return { tag: off.length === 5 && D.who ? 'Z' : s.tag, a: s.a, f: s.f, b: s.b, off: D.who ? off : null }; }) });
  }
  const kept = () => { const k = M.store.get(KEEP, null); return k && k.D && Array.isArray(k.D.secs) && k.D.secs.length && F.unpack(k.form) ? k : null; };

  // ------------------------------------------------------------------ the dialog
  const EXAMPLE = [['Intro', 9, 0.34], ['Verse', 14, 0.5], ['Chorus', 18, 0.96], ['Verse', 14, 0.55], ['Chorus', 18, 1], ['Bridge', 11, 0.42], ['Chorus', 16, 0.98]];
  function example() {
    let x = 0, s = 5, bars = ''; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (const [name, w, l] of EXAMPLE) { for (let i = 1; i < w * 4 - 1; i++) { const h = 22 * l * (0.62 + 0.38 * rnd()); bars += `M${x + i} ${(38 - h).toFixed(1)}v${(h * 2).toFixed(1)}`; } x += w * 4; }
    let y = 0; return `<svg class="fp-ex" viewBox="0 0 ${x} 64" aria-hidden="true">${EXAMPLE.map(([name, w, l], i) => { const q = `<rect x="${y}" width="${w * 4 - 1}" height="64" rx="2"/><text x="${y + 3}" y="9">${name}</text>`; y += w * 4; return q; }).join('')}<path d="${bars}"/></svg>`;
  }
  /** @param again go on with the picture that was used last */
  function open(file, again) {
    if (d && d.open) { if (file) look(file); return; }
    const old = !D && kept(); if (old) D = old.D;
    const me = (d = ui.dialog(`<h2>Song from a picture</h2><div class="fp"></div>`, { cls: 'fromp', onClose() { if (d !== me) return; d = null; mark = null; run++; } }));
    d.addEventListener('click', click); d.addEventListener('pointerdown', pull); d.addEventListener('keydown', keys); d.addEventListener('change', (e) => { if (e.target.matches('[type=file]') && e.target.files[0]) look(e.target.files[0]); });
    if (file) look(file); else if (again && D) found(); else ask();
  }
  const PICK = '<input type="file" accept="image/*" hidden>';
  function ask() {
    $('.fp', d).innerHTML = `<p>Share a screenshot of a song you like, from a music site or an editor. You get a new song that is built the same way: the same sections, as loud and as quiet, with the same instruments coming and going.</p><button class="fp-drop" data-pick>${example()}<b>${icon('picture')}Choose a picture</b><small>${M.TOUCH ? 'The whole waveform should be on it.' : 'Or drop it here, or paste it with Ctrl V. The whole waveform should be on it.'}</small></button><p class="hint">A picture can’t tell the tune, the chords or the sound, so the new song only shares the build. Your picture stays on this device.</p>${D ? `<p class="fp-more"><button data-back>Go on with your last picture (${D.secs.length} ${D.secs.length === 1 ? 'section' : 'sections'}${D.seconds ? ', ' + M.fmt(D.seconds) : ''})</button></p>` : ''}${PICK}`;
  }
  async function look(file) {
    const mine = ++run; mark = null;
    $('.fp', d).innerHTML = `<div class="fp-wait" role="status">${icon('picture')}Reading your picture…</div>${PICK}`;
    let p;
    try { p = await MG.picture.pixels(file); } catch (e) { if (mine === run && d) { ask(); ui.toast('This browser can’t open that picture. A PNG or JPEG screenshot works everywhere.'); } return; }
    await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 30))); // let the message show first
    if (mine !== run || !d) return;
    pic = p; seek(null);
  }
  /** Reads the picture, or the part of it that somebody drew a box around. */
  function seek(box) {
    let r = null; try { r = MG.picture.read(pic, box || undefined); } catch (e) { console.error(e); }
    if (!r || !r.secs.length) { draw(box ? 'No waveform found in that box. Draw it around the whole waveform, from its start to its end.' : 'No waveform found. If there is one on this picture, draw a box around it, from its start to its end.'); return; }
    D = from(r); pic.box = r.box; pic.feet = r.lanes.map((l) => l.y1); found();
  }
  /** The whole picture, to draw a box on. */
  function draw(say) {
    $('.fp', d).innerHTML = `<p class="fp-say" role="status">${esc(say)}</p><div class="fp-mark"><canvas></canvas><i hidden></i></div><div class="dlg-a"><button class="btn" data-pick>${icon('picture')}Another picture</button>${D && pic.box ? '<button class="btn" data-back>Back</button>' : ''}</div>${PICK}`;
    const cv = $('canvas', d), area = $('.fp-mark', d), k = Math.min(1, 1600 / pic.w); cv.width = Math.round(pic.w * k); cv.height = Math.round(pic.h * k); cv.getContext('2d').drawImage(pic.canvas, 0, 0, cv.width, cv.height);
    const at = (e) => { const r = cv.getBoundingClientRect(); return { x: M.clamp((e.clientX - r.left) / r.width, 0, 1), y: M.clamp((e.clientY - r.top) / r.height, 0, 1) }; }, i = $('i', area);
    area.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); area.setPointerCapture(e.pointerId); mark = { a: at(e) }; });
    area.addEventListener('pointermove', (e) => { if (!mark) return; const b = (mark.b = at(e)), { a } = mark; i.hidden = false; Object.assign(i.style, { left: Math.min(a.x, b.x) * 100 + '%', top: Math.min(a.y, b.y) * 100 + '%', width: Math.abs(a.x - b.x) * 100 + '%', height: Math.abs(a.y - b.y) * 100 + '%' }); });
    area.addEventListener('pointercancel', () => { mark = null; i.hidden = true; });
    area.addEventListener('pointerup', () => { const m = mark; mark = null; i.hidden = true; if (!m || !m.b) return; const { a, b } = m, box = { x0: Math.min(a.x, b.x) * pic.w, x1: Math.max(a.x, b.x) * pic.w, y0: Math.min(a.y, b.y) * pic.h, y1: Math.max(a.y, b.y) * pic.h }; if (box.x1 - box.x0 < 60 || box.y1 - box.y0 < 14) { ui.toast('Draw the box around the whole waveform.'); return; } seek(box); });
  }

  /** What was read, under the picture it was read from. */
  function found() {
    const n = D.secs.length, len = D.seconds || Math.round((n * 12) / 15) * 15 || 60, B = MG.studio.brief;
    if (!D.style) { D.style = B.style; D.flavor = B.flavor; }
    $('.fp', d).innerHTML = `<p class="fp-say" role="status"></p>
      <div class="fp-scroll" tabindex="-1"><div class="fp-wide" style="--n:${n}">${pic && pic.box ? '<div class="fp-pic"><span class="fp-l"></span><div><canvas></canvas></div></div>' : ''}<div class="fp-map"></div></div></div>
      <p class="fp-more"><span>Something wrong? Press a section to change it, or drag its edge to move it.${D.who ? ' Press a colour to switch an instrument on or off.' : ''}</span>${D.who ? '' : '<button data-who>Choose who plays when</button>'}${pic && pic.box ? '<button data-redraw>Not the right waveform?</button>' : ''}</p>
      <div class="fp-foot"><label class="ctl"><span class="lab">Length</span><input class="field" data-len value="${M.fmt(M.clamp(len, 5, LONG))}" autocomplete="off"></label><div class="ctl"><span class="lab">Style <small>You choose this, a picture has no sound</small></span><button class="pickst box" data-style aria-haspopup="dialog"></button></div>
      <div class="dlg-a"><button class="btn" data-pick aria-label="Another picture" title="Another picture">${icon('picture')}<span>Another picture</span></button><button class="btn main" data-write>${icon('create')}Write the song</button></div></div>${PICK}`;
    const input = $('[data-len]', d); input.addEventListener('input', () => { D.seconds = lengthOf() || D.seconds; say(); map(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); write(); } });
    say(); map(); style(); paint();
    if (!D.read && !D.typed && !M.TOUCH) input.select();
  }
  const lengthOf = () => { const v = M.parseTime($('[data-len]', d).value, 30); return v >= 5 && v <= LONG ? v : null; };
  function say() {
    const n = D.secs.length, shown = D.known.map((p) => M.LANES[p].toLowerCase()), list = (l) => l.join(', ').replace(/, ([^,]*)$/, ' and $1'), out = [`${n} ${n === 1 ? 'section' : 'sections'}${D.read ? `, ${M.fmt(D.seconds)} long` : ''}.`];
    if (!D.read) out.push('Your picture has no times on it, so please check the length.');
    if (!D.named) out.push(`${D.read ? 'Your picture has' : 'It has'} no section names${D.read ? ' on it' : ' either'}, so they are a guess from how loud each part is.`);
    else if (D.secs.some((s) => !s.sure)) out.push('Names with a dotted line are a guess.');
    out.push(shown.length ? `The ${list(shown)} ${shown.length === 1 && shown[0] !== 'drums' ? 'comes and goes as it does' : 'come and go as they do'} on your picture.` : D.who ? '' : 'It doesn’t show who plays when, so the song decides that.');
    const l = lengthOf(); if (l > M.MAX) out.push(`Songs here can be up to ${M.fmt(M.MAX)}, so a few sections are left out.`);
    $('.fp-say', d).textContent = out.filter(Boolean).join(' ');
  }
  function style() { const st = MG.STYLES[D.style]; $('[data-style]', d).innerHTML = `<span class="mini">${MG.studio.artOf(D.style, D.flavor)}</span><span><b>${D.flavor != null ? esc(MG.flavored(D.style, D.flavor).fname) : 'Any style'}</b><small>${esc(st.name)}</small></span>${icon('down')}`; }
  /** The sections as blocks, as wide as they are long and as tall as they are loud; below them who plays. */
  function map() {
    const count = {}, y = (v) => (100 - 8 - v * 62).toFixed(1) + '%';
    const titles = D.secs.map((s) => { const k = nameOf(s.tag); count[k] = (count[k] || 0) + 1; return [k, count[k]]; }), full = titles.map(([k, n]) => (count[k] > 1 ? `${k} ${n}` : k)), box = $('.fp-map', d), at = box.contains(document.activeElement) ? document.activeElement.dataset.at : '';
    box.innerHTML = '<span class="fp-l"></span>' + D.secs.map((s, i) => `<button class="fp-sec" data-sec="${i}" data-at="s${i}" aria-haspopup="menu" title="${esc(full[i])}, from ${from0(i)}" aria-label="${esc(full[i])}, from ${from0(i)}"><i style="clip-path:polygon(0 ${y(s.f)}, 100% ${y(s.b)}, 100% 100%, 0 100%)"></i><b${s.sure || !D.named ? '' : ' class="maybe"'}></b><small></small></button>`).join('')
      + (D.who ? PARTS.map((p) => `<span class="fp-l${D.known.includes(p) ? '' : ' own'}" style="--c:var(--${p})"${D.known.includes(p) ? '' : ' title="Not on your picture, so this is only a suggestion"'}>${M.LANES[p]}</span>` + D.secs.map((s, i) => `<button class="fp-c" data-cell="${p}" data-i="${i}" data-at="${p}${i}" style="--c:var(--${p})" aria-pressed="${!silent(s, p)}" aria-label="${M.LANES[p]} in ${esc(full[i])}"></button>`).join('')).join('') : '') + D.secs.slice(1).map((s, i) => `<i class="fp-grip" data-grip="${i + 1}" style="--i:${i + 1}"></i>`).join('');
    place();
    if (at) { const b = $(`[data-at="${at}"]`, box); if (b) b.focus({ preventScroll: true }); }
  }
  const from0 = (i) => M.fmt(Math.round(D.secs[i].a * (lengthOf() || D.seconds || 60)));
  /** Puts the blocks where they belong, and as much of their names as fits into them. */
  function place() {
    const z = (i) => (D.secs[i + 1] ? D.secs[i + 1].a : 1), secs = $$('.fp-sec', d);
    $('.fp-map', d).style.gridTemplateColumns = 'var(--lab) ' + D.secs.map((s, i) => `minmax(0, ${Math.max(1, Math.round((z(i) - s.a) * 1000))}fr)`).join(' ');
    $$('.fp-grip', d).forEach((g) => g.style.setProperty('--a', D.secs[+g.dataset.grip].a.toFixed(4))); secs.forEach((el, i) => ($('small', el).textContent = from0(i)));
    const room = secs.map((el) => el.clientWidth - 8); secs.forEach((el, i) => { const b = $('b', el), n = ui.fitName(nameOf(D.secs[i].tag), room[i]); b.textContent = n.text; b.style.fontStretch = n.wide; });
  }
  /** The waveform on the picture, exactly above the blocks. */
  function paint() {
    const cv = $('.fp-pic canvas', d); if (!cv) return;
    const edge = 14, w = cv.parentNode.getBoundingClientRect().width, { box } = pic, k = (w - edge) / (box.x1 - box.x0 + 1), dpr = Math.min(2, devicePixelRatio || 1), H = box.y1 - box.y0 + 1;
    cv.style.height = '0'; const room = M.clamp(innerHeight - 48 - d.scrollHeight - 4, Math.max(110, innerHeight * 0.18), 400), y0 = Math.max(0, box.y0 - Math.round(H * 0.3)), y1 = Math.max(box.y1, ...pic.feet.filter((y) => (y + 2 - y0) * k <= room)) + 1, rows = Math.min(pic.h - 1, y1) - y0 + 1, h = Math.min(rows * k, room), ky = h / rows; // as many whole lanes as there is room for, and in low windows the waveform a little flatter
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + 'px';
    const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.setTransform(dpr * k, 0, 0, dpr * ky, (edge - box.x0 * k) * dpr, -y0 * dpr * ky); g.drawImage(pic.canvas, 0, 0);
  }
  addEventListener('resize', () => { if (d && $('.fp-map', d)) { place(); paint(); } });

  // ------------------------------------------------------------------ putting it right
  /** Moves the beginning of a section, but never past its neighbours. */
  function shift(i, a) { const gap = Math.max(0.008, 1.5 / (lengthOf() || D.seconds || 60)), lo = D.secs[i - 1].a + gap, hi = (D.secs[i + 1] ? D.secs[i + 1].a : 1) - gap; if (lo < hi) D.secs[i].a = M.clamp(a, lo, hi); }
  function pull(e) {
    const g = e.target.closest('.fp-grip'); if (!g || e.button) return;
    e.preventDefault(); g.setPointerCapture(e.pointerId); g.classList.add('on');
    const i = +g.dataset.grip, box = $('.fp-map', d), r = box.getBoundingClientRect(), lab = $('span', box).getBoundingClientRect().width, W = r.width - lab, off = e.clientX - D.secs[i].a * W, move = (e) => { shift(i, (e.clientX - off) / W); place(); }, end = () => { g.removeEventListener('pointermove', move); if (d) map(); };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', end, { once: true }); g.addEventListener('pointercancel', end, { once: true });
  }
  function keys(e) {
    const b = e.target.closest('[data-sec]'), way = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!b || !way || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation(); if (+b.dataset.sec) { shift(+b.dataset.sec, D.secs[+b.dataset.sec].a + (way * (e.shiftKey ? 5 : 1)) / (lengthOf() || D.seconds || 60)); map(); }
  }
  function change(i, b) {
    const s = D.secs[i], end = D.secs[i + 1] ? D.secs[i + 1].a : 1, redo = () => { if (D.secs.length < 2) D.named = true; say(); map(); $('.fp-wide', d).style.setProperty('--n', D.secs.length); paint(); }, louder = (f) => { s.f = M.clamp(s.f * f, 0.05, 1); s.b = M.clamp(s.b * f, 0.05, 1); map(); };
    ui.menu(b, [...NAMES.map(([tag, label]) => ({ label, on: s.tag === tag, act: () => { s.tag = tag; s.sure = true; s.mine = tag === 'Z' ? {} : s.mine; redo(); } })), null,
      { label: 'Louder', icon: 'plus', disabled: Math.max(s.f, s.b) >= 1, act: () => louder(1.2) }, { label: 'Softer', icon: 'minus', disabled: Math.max(s.f, s.b) <= 0.08, act: () => louder(1 / 1.2) },
      { label: 'Cut in two', icon: 'scissors', disabled: end - s.a < 0.03 || D.secs.length >= 40, act: () => { const m = (s.f + s.b) / 2; D.secs.splice(i + 1, 0, Object.assign({}, s, { a: (s.a + end) / 2, f: m, mine: Object.assign({}, s.mine), off: s.off.slice() })); s.b = m; redo(); } },
      { label: 'Join with the next', icon: 'link', disabled: i === D.secs.length - 1, act: () => { s.b = D.secs[i + 1].b; D.secs.splice(i + 1, 1); redo(); } }], { cls: 'two', label: nameOf(s.tag) });
  }
  function click(e) {
    const b = e.target.closest('button'); if (!b || !d.contains(b)) return;
    const x = b.dataset;
    if ('pick' in x) { const f = $('[type=file]', d); f.value = ''; f.click(); } else if ('sec' in x) change(+x.sec, b); else if (x.cell) { const s = D.secs[+x.i]; s.mine[x.cell] = !silent(s, x.cell); if (s.tag === 'Z' && !s.mine[x.cell]) { s.tag = 'b'; PARTS.forEach((p) => { if (p !== x.cell) s.mine[p] = true; }); } map(); }
    else if ('redraw' in x) draw('Draw a box around the waveform, from its start to its end.'); else if ('back' in x) found(); else if ('who' in x) { D.who = true; found(); }
    else if ('style' in x) MG.studio.pickStyle({ style: D.style, flavor: D.flavor, pick: (s, f) => { D.style = s; D.flavor = f; style(); } });
    else if ('write' in x) write();
  }
  function write() {
    const l = lengthOf();
    if (!l) { ui.toast(`Type how long the song is, like 2:44. Up to ${M.fmt(LONG)}.`); $('[data-len]', d).focus(); return; }
    D.seconds = l; D.typed = true;
    const form = formOf(l), { style, flavor } = D;
    M.store.set(KEEP, { form, D });
    d.close(); ui.go('create'); MG.studio.fromForm({ form, style, flavor, duration: M.clamp(Math.round(l), M.MIN, M.MAX) });
  }

  // ------------------------------------------------------------------ pictures can be pasted or dropped on any page
  const isPicture = (f) => !!f && (/^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|avif|heic)$/i.test(f.name || ''));
  addEventListener('paste', (e) => { const f = e.clipboardData && [...e.clipboardData.files].find(isPicture); if (!f || (e.target.closest && e.target.closest('input, textarea') && e.clipboardData.getData('text/plain'))) return; e.preventDefault(); open(f); });
  const files = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); }); // without this, dropping a file would replace the app with it
  addEventListener('drop', (e) => {
    if (!files(e)) return;
    const f = e.dataTransfer.files[0], done = e.defaultPrevented; e.preventDefault(); if (done || !f) return;
    if (isPicture(f)) open(f); else if (MG.video && !d) { ui.go('create'); MG.video.add(f); }
  });

  /** What the Shape menu says about the picture that was used last. */
  const last = () => { const k = kept(); if (!k) return null; const { seconds, secs } = F.unpack(k.form); return { form: k.form, hint: `${secs.length} ${secs.length === 1 ? 'section' : 'sections'}, ${M.fmt(seconds)}`, seconds }; };
  MG.blueprint = { open, last, example, isPicture, get data() { return D; } };
})();
