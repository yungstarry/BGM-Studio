/* The score as an interface. On top the waveform of the whole track, cut into its named sections; below it every note on
   five lanes, in boxes that show where each group plays, with the big moment and a mixer. Each box can be turned off by itself.
   The waveform is drawn from the score at first and from the recording as soon as there is one. Everything lights up once
   it is recorded, takes full colour when played, and notes flash while they sound. Below the waveform there is one of
   these at a time: the lanes (Mix), the energy of the song (energy.js) or its sound effects (fx-panel.js). */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, now = MG.now, player = now.player, ui = MG.ui, { esc, $, $$ } = ui, { icon } = MG, PARTS = M.PARTS;
  const COLOR = { drums: '#FF7A59', bass: '#F5B83D', chords: '#4CC38A', melody: '#5B9DFF', extras: '#B58CFF' };
  const WORDS = { intro: 'Intro', A: 'Verse', B: 'Chorus', C: 'Break', outro: 'Outro' }; // for tracks that are one long curve; songs name their own sections
  const GREY = '#6B6A68'; // what is turned off
  const TAKES = { drums: 'New drums', bass: 'New bass', chords: 'New chords', melody: 'New melody', extras: 'New extras' };
  const LOW = 'gkick lkick k8 k8s k9 khd khs skick kbm kpn kun giant gran granroll timp timproll gong cajb darlo framem'.split(' '), MID = 'tom tm9 gtoml gtomh congl congh conga bongh frame darhi darsl cajs anvil brake wood wood2 agoh cowbell claves guiro whip tkd'.split(' '), BACK = 'gsnare lsnare s8 s9 sdn ssnr snr clp clap snp str rm gxstick lxstick snb snc cpb rmb'.split(' ');
  const rowOf = (i) => (LOW.includes(i) ? 3 : MID.includes(i) ? 2 : BACK.includes(i) ? 1 : 0);
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  /** The sections of a song as named blocks. */
  const sectionsOf = (song) => song.sections.map((s, i, all) => ({
    type: s.type, name: MG.FORM.NAMES[s.tag] || WORDS[s.type] || s.type, start: i ? s.time : 0, end: i + 1 < all.length ? all[i + 1].time : song.duration,
    peak: s.isPeak && s.type === 'B', up: !!song.lift && Math.abs(s.time - song.lift.t) < 0.1,
  }));
  /** Where a group of instruments plays: at most one box per section, from its first sound to its last, with the section's number. */
  function clipsOf(song, secs, events, drums) {
    const bar = song.barSec * 1.02, out = [];
    for (const [i, s] of secs.entries()) {
      let a = Infinity, b = -1;
      for (const e of events) {
        if (e.t >= s.end - 0.06) break;
        if (e.land) continue;
        const to = e.t + (drums ? 0.3 : e.d || 0.3);
        if (e.t >= s.start - 0.06 || to > s.start + Math.min(bar, (s.end - s.start) * 0.4)) { a = Math.min(a, e.t); b = Math.max(b, to); }
      }
      if (b < 0) continue;
      if (a < s.start + bar) a = s.start;
      if (b > s.end - bar) b = s.end;
      out.push([a, b, i]);
    }
    return out;
  }
  /** The instrument that carries the tune of a song, in words. */
  const leadOf = (song) => { const l = heard(song.events.filter((e) => e.part === 'melody')); return l.length ? cap(l[0]) : ''; };
  /** The two or three sounds that matter most in a lane. */
  function heard(list) {
    const n = new Map();
    for (const e of list) { const k = MG.instruments.find(e.inst).name; n.set(k, (n.get(k) || 0) + (e.d ? Math.min(e.d, 4) + 0.3 : 0.5) * e.v); }
    return [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
  }

  const MODES = { mix: 'Mix', inst: 'Instruments', energy: 'Energy', fx: 'Effects' }, MODE = 'bgm.mode.v1';
  /** o: onHit(seconds, done), onTake(part), onMix(mix), onPlay(), onSeek(seconds), onGo(seconds): a time that was typed; what stands still stays still, onLoop(section|null), onCurve(text|null, done|null), onFx(list, label), onFxNew(list, label): on a new version, onAlone(): plays the effects without the music */
  function timeline(box, o) {
    let song = null, t = null, mix = null, secs = [], lanes = [], width = 0, tall = 0, drag = null, ghost = -1, shown = '', trying = false, mode = M.store.get(MODE, 'mix');
    if (!MODES[mode]) mode = 'mix';
    box.innerHTML = `<div class="tl-corner"><button class="playb" data-t="play" aria-label="Play"></button><div class="tl-clock"><button data-t="at" title="Press to type a time, like 0:12.5. The white line goes there"><b>0:00</b></button><input maxlength="12" autocomplete="off" spellcheck="false" aria-label="Go to a time" title="Type a time, like 0:12.5, and press Enter"><span></span></div><button class="ib" data-t="vol" aria-label="Volume" title="Volume (M mutes)" aria-haspopup="true"></button><button class="ib" data-t="loop" aria-label="Loop"></button></div>
      <div class="tl-ruler" role="slider" tabindex="0" aria-label="Position in the track"><div class="ticks"></div><div class="wave"><div class="secs"></div><canvas></canvas></div></div>
      <div class="tl-tabs seg" role="tablist" aria-label="What to change">${Object.entries(MODES).map(([k, l]) => `<button role="tab" data-mode="${k}">${l}</button>`).join('')}</div>
      <div class="tl-film" hidden><div class="lane-h"><b>Your video</b></div><div class="film"></div></div>
      ${PARTS.map((p) => `<div class="lane-h" data-p="${p}" style="--c:${COLOR[p]}"><div class="ln"><b>${M.LANES[p]}</b><button data-t="inst"></button></div><div class="lb"><button class="ib" data-t="mute"></button><button class="ib" data-t="solo" aria-label="Hear only ${M.LANES[p].toLowerCase()}" title="Hear only this">${icon('solo')}</button><button class="ib" data-t="take" aria-label="${TAKES[p]}" title="${TAKES[p]}: play this part differently">${icon('take')}</button></div><label class="lv"><input type="range" min="0" max="120" step="5" aria-label="${M.LANES[p]} volume"><i></i></label></div><div class="lane" data-p="${p}" style="--c:${COLOR[p]}"><canvas></canvas><div class="bxs" role="group" aria-label="${M.LANES[p]}, section by section"></div></div>`).join('')}
      ${Object.keys(MODES).slice(1).map((k) => `<div class="tl-side ${k}-side" hidden></div><div class="tl-main ${k}-main" hidden></div>`).join('')}
      <div class="tl-over"><i class="head"></i><i class="ghost"></i><div class="hit" role="slider" tabindex="0" aria-label="Big moment"><span>${icon('flag')}<b></b></span></div></div>`;
    const ruler = $('.tl-ruler', box), over = $('.tl-over', box), head = $('.head', box), ghostEl = $('.ghost', box), hit = $('.hit', box), film = $('.tl-film', box), waveBox = $('.wave', box);
    const wv = { cv: $('.wave canvas', box), rest: document.createElement('canvas'), lit: document.createElement('canvas'), mark: null };
    const X = (s) => (s / song.duration) * width, S = (x) => M.clamp(x / width, 0, 1) * song.duration;
    const live = () => t && now.is(t.id);
    const about = { X, S, live, get song() { return song; }, get track() { return t; }, get secs() { return secs; }, get width() { return width; }, get mix() { return mix; }, color: COLOR, edit: (fn) => setMix(fn), peakTime: () => peakTime(), snap: (s, px) => (o.snap ? o.snap(s, px) : s), get cuts() { return MG.host ? MG.host.cuts() : []; }, onCurve: (c, done) => o.onCurve(c, done), onFx: (l, label) => o.onFx(l, label), onFxNew: (l, label) => o.onFxNew(l, label), onAlone: () => o.onAlone() };
    const panels = Object.fromEntries([['inst', MG.instPanel], ['energy', MG.energyPanel], ['fx', MG.fxPanel]].map(([k, make]) => [k, make(Object.assign(Object.create(about), { side: $(`.${k}-side`, box), main: $(`.${k}-main`, box) }))]));
    function setMode(m) {
      if (panels[mode] && panels[mode].hide && m !== mode) panels[mode].hide();
      if (m !== 'fx' && live()) player.alone(false); // the button for it is only there
      mode = m; box.dataset.mode = m; M.store.set(MODE, m);
      $$('.tl-tabs button', box).forEach((b) => { const on = b.dataset.mode === m; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
      $$('.lane-h[data-p], .lane', box).forEach((e) => { e.hidden = m !== 'mix'; });
      for (const k of Object.keys(panels)) { $(`.${k}-side`, box).hidden = $(`.${k}-main`, box).hidden = k !== m; }
      if (song) { layout(); if (panels[m]) panels[m].show(); }
      ui.poke();
    }

    // ---------------------------------------------------------------- drawing the notes
    function layout() {
      const r = waveBox.getBoundingClientRect(), b = box.getBoundingClientRect();
      width = r.width; over.style.left = r.left - b.left + 'px'; over.style.width = r.width + 'px'; over.style.top = ruler.getBoundingClientRect().top - b.top + 'px';
      wv.mark = null;
      if (song && width) lanes.forEach(paint);
    }
    /** The waveform, once in the track's colour and once in white for the part that was played. */
    function paintWave(tape) {
      const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(width * dpr), H = Math.round(waveBox.clientHeight * dpr), [top, body, known] = MG.tape.picture(M.sift(song, mix), tape, W, { levels: M.gains(mix), holes: M.holes(mix, song) });
      for (const c of [wv.cv, wv.rest, wv.lit]) { c.width = W; c.height = H; }
      const g = wv.lit.getContext('2d'), roof = 17 * dpr, mid = (roof + H - 3 * dpr) / 2, tall = mid - roof, gap = new Uint8Array(W);
      for (const s of secs.slice(1)) for (let x = Math.round(X(s.start) * dpr), k = 0; k < 2 * dpr; k++) gap[x - 1 - k] = 1; // the blocks don't touch
      g.fillStyle = '#fff';
      for (let x = 0; x < W; x++) {
        if (gap[x]) continue;
        const a = Math.max(dpr / 2, top[x] * tall), b = body[x] * tall, on = known[x] ? 1 : 0.5;
        g.globalAlpha = 0.5 * on; g.fillRect(x, mid - a, 1, a * 2);
        g.globalAlpha = on; g.fillRect(x, mid - b, 1, b * 2);
      }
      const r = wv.rest.getContext('2d'); r.drawImage(wv.lit, 0, 0); r.globalCompositeOperation = 'source-in'; r.fillStyle = MG.cover.tint(t.art, '#111112'); r.fillRect(0, 0, W, H);
    }
    /** All notes of a lane in full colour, kept as a picture; each frame only decides how much of it shows. */
    function paint(l) {
      const dpr = Math.min(2, devicePixelRatio || 1), w = width, h = l.cv.clientHeight, on = M.audible(mix, l.part), pic = (l.pic = l.pic || document.createElement('canvas'));
      if (!w || !h) return;
      for (const c of [pic, l.cv]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      l.h = h; l.dpr = dpr;
      const g = pic.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      l.spots = l.events.map((e) => spot(l, e)); l.holes = M.holes(mix, song)[PARTS.indexOf(l.part)];
      const gone = l.events.map((e) => !M.sounds(mix, l.part, MG.instruments.keyOf(e.inst))); l.gone = gone;
      const draw = (color, strength) => {
        g.fillStyle = color;
        // a box wherever this group plays
        for (const [a, b] of l.clips) { const x = X(a), e = X(b) - 2; if (e - x < 1) continue; g.globalAlpha = 0.13; g.beginPath(); if (g.roundRect) g.roundRect(x, 3, e - x, h - 6, 3); else g.rect(x, 3, e - x, h - 6); g.fill(); }
        l.events.forEach((e, i) => {
          const [x, y, bw, bh] = l.spots[i];
          g.fillStyle = gone[i] ? GREY : color; g.globalAlpha = Math.min(1, 0.4 + 0.65 * e.v) * strength * (gone[i] && on ? 0.5 : 1);
          if (e.land) { g.globalAlpha *= 0.5; g.beginPath(); g.moveTo(x, y + bh); g.lineTo(x + bw, y + bh); g.lineTo(x + bw, y); g.fill(); } else g.fillRect(x, y, bw, bh);
        });
      };
      draw(on ? COLOR[l.part] : GREY, 1);
      if (!on || !l.holes.length) return;
      // boxes that are turned off
      g.save(); g.beginPath();
      for (const [a, b] of l.holes) g.rect(X(a), 0, X(Math.min(b, song.duration)) - X(a), h);
      g.clip(); g.clearRect(0, 0, w, h); draw(GREY, 0.45); g.restore();
    }
    function spot(l, e) {
      const h = l.h, x = X(e.t);
      if (e.land) { const n = { swell2: 2, swell4: 4, swell8: 8 }[e.inst] || 3, w = X(n * song.beatSec); return [x - w, 5, w, h - 10]; }
      if (l.part === 'drums') { const r = rowOf(e.inst), rh = (h - 12) / 4, bh = Math.max(2, (rh - 2) * (0.35 + 0.65 * e.v)); return [x, 6 + r * rh + (rh - 2 - bh) / 2, Math.max(1.6, Math.min(3, X(0.07))), bh]; }
      const span = Math.max(9, l.hi - l.lo), nh = M.clamp((h - 14) / (span + 1), 2.5, 7), mid = (l.lo + l.hi) / 2, y = 7 + (h - 14 - nh) * (1 - (e.m - (mid - span / 2)) / span);
      return [x, y, Math.max(1.6, X(Math.min(e.d || 0.2, song.duration - e.t)) - 0.6), nh];
    }
    function frame() {
      if (!song || !box.offsetParent || !width) return;
      const mine = live(), held = drag && drag.seek && (!drag.head || drag.moved) && ghost >= 0, pos = held ? S(ghost) : mine ? player.position() : 0, tape = mine ? player.tape : null, going = tape && !tape.done && (tape.running || player.waiting);
      head.style.transform = `translateX(${X(pos).toFixed(2)}px)`;
      if (ghost >= 0) ghostEl.style.transform = `translateX(${ghost.toFixed(1)}px)`;
      ghostEl.hidden = ghost < 0;
      { // the waveform
        const own = tape && !trying && tape.id.split('~')[0] === t.id ? tape : null, half = own && own.song.whole && own.running && wv.mark != null; // (an instrument was turned on or off: the picture changes once, when it is recorded)
        const mark = own ? own.id + own.traced + (own.done ? 'd' : '') : -1;
        if (wv.mark !== mark && !half) { wv.mark = mark; paintWave(own); }
        const g = wv.cv.getContext('2d'), W = wv.cv.width, H = wv.cv.height, p = Math.round((pos / song.duration) * W);
        g.clearRect(0, 0, W, H);
        if (p < W) g.drawImage(wv.rest, p, 0, W - p, H, p, 0, W - p, H);
        if (p > 0) g.drawImage(wv.lit, 0, 0, p, H, 0, 0, p, H);
      }
      if (mode === 'mix') lanes.forEach((l, k) => {
        const g = l.cv.getContext('2d'), W = l.cv.width, H = l.cv.height, px = (s) => (s / song.duration) * W, p = Math.round(px(pos)), pic = l.pic;
        if (!W || !pic) return;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
        const put = (a, b, alpha) => { a = Math.floor(a); b = Math.ceil(b); if (b > a) { g.globalAlpha = alpha; g.drawImage(pic, a, 0, b - a, H, a, 0, b - a, H); } }, on = M.audible(mix, l.part), lit = on ? 0.7 : 0.4, dim = 0.3;
        // still being recorded: faint; recorded: clear; played: full colour
        if (going) { let x = 0; for (const [a, b] of tape.spans(tape.lanes[k])) { const s = Math.max(p, px(a / tape.length * song.duration)), e = Math.max(p, px(b / tape.length * song.duration)); put(Math.max(x, p), s, dim); put(s, e, lit); x = e; } put(Math.max(x, p), W, dim); } else put(p, W, lit);
        put(0, p, on ? 1 : 0.45);
        if (mine && on && player.playing && !player.waiting && !MG.tape.shut(l.holes, pos)) { // what is sounding this instant
          const d = l.dpr; g.globalAlpha = 1; g.fillStyle = '#FFF6EA';
          let i = after(l.events, pos);
          while (--i >= 0 && l.events[i].t > pos - l.long) { const e = l.events[i]; if (e.t + Math.max(0.09, e.d || 0) > pos && !e.land && !l.gone[i]) { const [x, y, w, h] = l.spots[i]; g.fillRect((x - 0.5) * d, (y - 0.5) * d, (w + 1) * d, (h + 1) * d); } }
        }
      });
      if (mode === 'inst') panels.inst.frame(mine && player.playing && player.run ? pos : -1);
      const still = held || !(mine && player.playing), c = M.fmtTenths(pos) + (still ? '' : ' '); if (c !== shown) { shown = c; $('.tl-clock b', box).textContent = still && pos > 0 ? M.fmtTenths(pos) : M.fmt(pos); ruler.setAttribute('aria-valuenow', Math.round(pos)); ruler.setAttribute('aria-valuetext', M.fmt(pos)); const i = secs.findIndex((s) => pos >= s.start && pos < s.end); $$('.sec', box).forEach((b, j) => b.classList.toggle('now', mine && j === i)); $('.tl-clock span', box).dataset.now = mine && i >= 0 ? secs[i].name : ''; }
      PARTS.forEach((p, i) => { const v = mine && player.playing ? player.meter(i) : 0, m = lanes[i].meter; lanes[i].lv = v > lanes[i].lv ? v : lanes[i].lv * 0.86; m.style.transform = `scaleX(${lanes[i].lv.toFixed(3)})`; });
    }
    /** Index of the first event after a moment (events are in time order). */
    function after(ev, s) { let a = 0, b = ev.length; while (a < b) { const m = (a + b) >> 1; if (ev[m].t <= s) a = m + 1; else b = m; } return a; }

    // ---------------------------------------------------------------- showing a song
    /** draft: a score that is only being tried out (a control is still moving). */
    function show(x, track, m, draft) {
      song = x; t = track; mix = m; secs = sectionsOf(x); trying = !!draft; wv.mark = null;
      box.style.setProperty('--tint', MG.cover.tint(t.art, '#111112'));
      lanes = PARTS.map((part, i) => {
        const ev = x.events.filter((e) => e.part === part), notes = ev.filter((e) => e.m && !e.land), old = lanes[i], cv = $(`.lane[data-p=${part}] canvas`, box), lh = $(`.lane-h[data-p=${part}]`, box);
        const l = { part, cv, head: lh, events: ev, clips: clipsOf(x, secs, ev, part === 'drums'), lo: notes.length ? Math.min(...notes.map((e) => e.m)) : 0, hi: notes.length ? Math.max(...notes.map((e) => e.m)) : 1, long: Math.min(12, Math.max(0.2, ...ev.map((e) => e.d || 0))), pic: old && old.pic, lv: old ? old.lv : 0, meter: $('.lv i', lh), row: cv.nextElementSibling, spots: [], holes: [] };
        lh.classList.toggle('silent', !ev.length);
        return l;
      });
      if (!width) layout(); else lanes.forEach(paint);
      boxes();
      const dur = x.duration, step = [2, 5, 10, 15, 30, 60].find((s) => (s / dur) * width > 54) || 60;
      $('.ticks', box).innerHTML = Array.from({ length: Math.floor((dur - step * 0.35) / step) + 1 }, (_, i) => `<span style="left:${((i * step) / dur) * 100}%">${M.fmt(i * step)}</span>`).join('');
      $('.secs', box).innerHTML = secs.map((s, i) => { // a block too narrow for its name goes without: the tooltip has it
        const w = ((s.end - s.start) / dur) * width, span = `${M.fmt(s.start)} to ${M.fmt(s.end)}`;
        const nm = ui.fitName(s.name, w - 9, s.up ? ' ↑' : '');
        return `<div class="sec${s.peak ? ' peak' : ''}" style="left:${(s.start / dur) * 100}%;width:${((s.end - s.start) / dur) * 100}%"><button class="nm" data-s="${i}" aria-label="Play the ${esc(s.name.toLowerCase())}, ${span}" title="${esc(s.name)}, ${span}. Click the name to play from here" style="font-stretch:${nm.wide}">${esc(nm.text)}</button>${w > 58 ? `<button class="lp" data-l="${i}" aria-label="Loop the ${esc(s.name.toLowerCase())}" title="Loop this part">${icon('loop')}</button>` : ''}</div>`;
      }).join('');
      $('.tl-clock span', box).textContent = M.fmtLen(dur, t.settings.frameRate); shown = '';
      ruler.setAttribute('aria-valuemax', Math.round(dur));
      if (!drag || !drag.hit) placeHit();
      if (!draft) controls();
      if (panels[mode]) panels[mode].show(draft);
      box.classList.toggle('draft', !!draft);
      ui.poke();
    }
    /** The buttons that turn single boxes off: one at the top right of each box. */
    function boxes() {
      for (const l of lanes) {
        const had = l.row.contains(document.activeElement) ? document.activeElement.dataset.b : null, px = (s) => (s / song.duration) * width;
        l.row.innerHTML = l.clips.map(([a, b, i], k) => { const w = px(b - a) - 2; return w < 6 ? '' : `<div class="bx${w < 34 ? ' slim' : ''}${w < 17 ? ' tiny' : ''}" style="left:${(a / song.duration) * 100}%;width:${w.toFixed(1)}px"><button class="bm" data-b="${i}" tabindex="${k ? -1 : 0}"></button></div>`; }).join('');
        if (had != null) { const b = $(`[data-b="${had}"]`, l.row); if (b) reach(b); }
      }
      marks();
    }
    /** One Tab stop for each lane; the arrow keys go from box to box. */
    function reach(b) { $$('.bm', b.closest('.bxs')).forEach((x) => { x.tabIndex = x === b ? 0 : -1; }); b.focus({ preventScroll: true }); }
    function marks() {
      for (const l of lanes) for (const b of $$('.bm', l.row)) {
        const i = +b.dataset.b, off = boxOff(l.part, i), s = secs[i], where = `the ${M.LANES[l.part].toLowerCase()} in the ${s.name.toLowerCase()}, ${M.fmt(s.start)} to ${M.fmt(s.end)}`;
        if (b.dataset.off !== String(off)) { b.dataset.off = off; b.innerHTML = icon(off ? 'muted' : 'volume'); b.setAttribute('aria-pressed', off); }
        b.setAttribute('aria-label', (off ? 'Turn on ' : 'Turn off ') + where); b.title = off ? 'Turn on here' : 'Turn off here'; b.parentNode.classList.toggle('off', off);
      }
    }
    /** What plays in a lane, in words; pressing it opens the list of all its instruments. */
    function names(l) {
      const b = $('.ln button', l.head), all = MG.instruments.list(song)[l.part], off = all.filter((i) => (mix.off[l.part] || []).includes(i.key)).length, lone = mix.lone && mix.lone.p === l.part && all.find((i) => i.key === mix.lone.k);
      b.disabled = !all.length; b.title = all.length ? 'Turn single instruments on or off' : '';
      b.textContent = lone ? `Only ${lone.name}` : !all.length ? 'Not in this track' : off === all.length ? 'All off' : (off ? off + ' off · ' : '') + cap(heard(l.events.filter((e) => !(mix.off[l.part] || []).includes(MG.instruments.keyOf(e.inst)))).join(', '));
    }
    const boxOff = (p, i) => mix.muted[p] || !!(mix.cut[p] && mix.cut[p].includes(i));
    /** Turns one box on or off. A row whose last box goes off is off as a whole, and its own button brings all of it back. */
    function flipBox(l, i) {
      const p = l.part, all = l.clips.map((c) => c[2]);
      setMix((m) => {
        const off = new Set(m.muted[p] ? all : m.cut[p] || []);
        if (off.has(i)) off.delete(i); else off.add(i);
        if (m.solo && m.solo !== p) m.solo = null;
        m.lone = null;
        m.muted[p] = all.every((k) => off.has(k));
        if (m.muted[p] || !off.size) delete m.cut[p]; else m.cut[p] = [...off].sort((a, b) => a - b);
      });
    }
    const peakTime = () => { const p = secs.find((s) => s.peak) || secs.find((s) => s.type === 'B'); return t.settings.hit != null ? t.settings.hit : p ? p.start : null; };
    function placeHit(at = peakTime()) {
      hit.hidden = at == null || (t.settings.hit == null && at < 0.5);
      if (at == null) return;
      hit.style.left = (at / song.duration) * 100 + '%';
      $('b', hit).textContent = M.fmtTenths(at); hit.classList.toggle('set', t.settings.hit != null);
      hit.classList.toggle('flip', at / song.duration > 0.8);
      // the ruler's numbers make way for the flag
      const f = $('span', hit).getBoundingClientRect(), a = over.getBoundingClientRect().left;
      $$('.ticks span', box).forEach((n) => { const x = (parseFloat(n.style.left) / 100) * width; n.style.visibility = f.width && x + 32 > f.left - a && x < f.right - a + 2 ? 'hidden' : ''; });
      hit.setAttribute('aria-valuenow', at.toFixed(1)); hit.setAttribute('aria-valuetext', M.fmtTenths(at)); hit.setAttribute('aria-valuemax', song.duration);
      hit.title = 'Drag the big moment to where your video needs it';
    }
    function controls() {
      if (!mix) return;
      for (const l of lanes) {
        const p = l.part, on = M.audible(mix, p), m = $('[data-t=mute]', l.head), s = $('[data-t=solo]', l.head), r = $('input', l.head), v = mix.levels[p];
        m.innerHTML = icon(mix.muted[p] ? 'muted' : 'volume'); m.setAttribute('aria-pressed', mix.muted[p]); m.setAttribute('aria-label', (mix.muted[p] ? 'Turn on ' : 'Turn off ') + M.LANES[p].toLowerCase()); m.title = mix.muted[p] ? 'Turn on' : 'Turn off';
        s.setAttribute('aria-pressed', !mix.lone && mix.solo === p);
        if (document.activeElement !== r) r.value = v; r.style.setProperty('--p', (v / 120) * 100 + '%'); r.title = `Level ${v}%. Double-click for 100%`;
        l.head.classList.toggle('off', !on); l.cv.parentNode.classList.toggle('off', !on);
        names(l);
      }
      marks(); state();
    }
    function state() {
      if (!t) return;
      const b = $('[data-t=play]', box), mine = live();
      b.innerHTML = mine ? ui.playIcon() : icon('play'); b.setAttribute('aria-label', mine && player.playing ? 'Pause' : 'Play');
      $('[data-t=vol]', box).innerHTML = icon(player.volume ? 'volume' : 'muted');
      const l = $('[data-t=loop]', box), lp = mine ? now.loop : 'off'; l.innerHTML = icon('loop'); l.setAttribute('aria-pressed', lp !== 'off'); l.title = lp === 'off' ? 'Loop the track' : 'Stop looping';
      const r = mine && lp === 'section' && player.loop;
      $$('.sec', box).forEach((x, i) => x.classList.toggle('looping', !!r && Math.abs(secs[i].start - r.start) < 0.05));
    }

    // ---------------------------------------------------------------- hands on
    const remix = () => { controls(); if (mode === 'inst') panels.inst.mixed(); else lanes.forEach(paint); const sound = M.sift(song, mix).sift; if (sound === wv.sift || !live()) wv.mark = null; wv.sift = sound; ui.poke(); };
    const setMix = (fn) => { const m = M.cleanMix(mix); fn(m); mix = m; remix(); o.onMix(m); };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-t], [data-s], [data-l], [data-b], [data-mode]'); if (!b || !song || b === box) return;
      if (b.dataset.mode) { setMode(b.dataset.mode); return; }
      if (b.dataset.b) { flipBox(lanes.find((l) => l.row.contains(b)), +b.dataset.b); return; }
      const lh = b.closest('.lane-h'), p = lh && lh.dataset.p, d = b.dataset;
      if (d.t === 'inst') { setMode('inst'); const g = $(`.inst-main [data-p=${p}]`, box); if (g) { g.scrollIntoView({ block: 'nearest' }); $('button', g).focus({ preventScroll: true }); } } else if (d.t === 'play') o.onPlay(); else if (d.t === 'at') askTime(); else if (d.t === 'vol') ui.volume(b); else if (d.t === 'loop') { if (live()) now.setLoop(now.loop === 'off' ? 'track' : 'off'); } else if (d.t === 'mute') setMix((m) => { m.muted[p] = !m.muted[p]; m.solo = m.lone = null; }); else if (d.t === 'solo') setMix((m) => { m.solo = m.solo === p && !m.lone ? null : p; m.lone = null; }); else if (d.t === 'take') o.onTake(p, TAKES[p]);
      else if (d.s) o.onSeek(secs[+d.s].start, true); else if (d.l) { const s = secs[+d.l], same = live() && now.loop === 'section' && player.loop && Math.abs(player.loop.start - s.start) < 0.05; o.onLoop(same ? null : { start: s.start, end: s.end }); }
    });
    box.addEventListener('input', (e) => { const lh = e.target.closest('.lane-h'); if (lh) { const v = +e.target.value; setMix((m) => { m.levels[lh.dataset.p] = Math.abs(v - 100) < 4 ? 100 : v; m.muted[lh.dataset.p] = false; }); } });
    box.addEventListener('dblclick', (e) => { const lh = e.target.closest('.lv') && e.target.closest('.lane-h'); if (lh) setMix((m) => { m.levels[lh.dataset.p] = 100; }); });
    // The time can be typed: the white line goes to that moment and stays there.
    const clock = $('.tl-clock', box), typed = $('input', clock);
    function askTime() { typed.value = typed.dataset.was = M.fmtTenths(live() ? player.position() : 0); clock.classList.add('typing'); typed.focus({ preventScroll: true }); typed.select(); }
    /** firm: Enter was pressed. Otherwise something else was pressed, and a time that can't be is forgotten. */
    function goTo(firm) {
      if (!clock.classList.contains('typing')) return;
      const v = typed.value.trim().replace(',', '.').replace(/\s*(s|sec|seconds?)$/i, ''), s = M.parseTime(v, t.settings.frameRate || 30), far = s > song.duration + 0.05;
      if (typed.value === typed.dataset.was || (!firm && (!(s >= 0) || far))) { clock.classList.remove('typing'); return; }
      if (!(s >= 0) || far) { ui.toast(far ? `This song is ${M.fmtLen(song.duration, t.settings.frameRate)} long. Type a time before that.` : 'Type a time like 0:12, 0:12.5 or 12.5'); typed.select(); return; }
      clock.classList.remove('typing'); if (firm) $('button', clock).focus({ preventScroll: true });
      if (o.onScrub) o.onScrub(s); o.onGo(s); ui.poke();
    }
    typed.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); goTo(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); clock.classList.remove('typing'); $('button', clock).focus({ preventScroll: true }); } });
    typed.addEventListener('blur', () => goTo(false));
    const TIME = '.lane, .ticks, .film, .wave, .fx-map, .ins-w'; // where a press goes to a moment of the song
    const xOf = (e) => e.clientX - over.getBoundingClientRect().left;
    box.addEventListener('pointerdown', (e) => {
      if (!song || e.button) return;
      if (e.target.closest('.hit')) { drag = { hit: true, moved: false, from: xOf(e), at: peakTime() }; hit.setPointerCapture(e.pointerId); hit.classList.add('drag'); e.preventDefault(); return; }
      if (e.target.closest('.head') && !ui.handOn(e, box)) { drag = { seek: true, head: true, from: xOf(e) }; box.setPointerCapture(e.pointerId); box.classList.add('seek'); e.preventDefault(); return; }
      if (e.target.closest(TIME) && !e.target.closest('button')) { drag = { seek: true }; box.classList.add('seek'); box.setPointerCapture(e.pointerId); ghost = M.clamp(xOf(e), 0, width); ui.poke(); }
    });
    box.addEventListener('pointermove', (e) => {
      if (!song) return;
      const x = xOf(e);
      if (drag && drag.hit) {
        if (!drag.moved && Math.abs(x - drag.from) < 3) return;
        drag.moved = true;
        let s = M.clamp(drag.at + ((x - drag.from) / width) * song.duration, 3, M.lastHit(song.duration));
        if (o.snap) s = o.snap(s, song.duration / width);
        drag.now = Math.round(s * 10) / 10; placeHit(drag.now); o.onHit(drag.now, false);
        return;
      }
      if (drag && drag.head && !drag.moved) { if (Math.abs(x - drag.from) < 3) return; drag.moved = true; }
      const inside = (e.target.closest(TIME) && !e.target.closest('button')) || (drag && drag.seek);
      ghost = inside && (e.pointerType === 'mouse' || drag) ? M.clamp(x, 0, width) : -1;
      if (ghost >= 0) ghostEl.dataset.t = M.fmtTenths(S(ghost));
      if (drag && drag.seek && o.onScrub) o.onScrub(S(ghost));
      ui.poke();
    });
    const up = (e) => {
      if (!drag) return;
      const d = drag; drag = null;
      hit.classList.remove('drag'); box.classList.remove('seek');
      if (d.head && !d.moved) { const b = e.type === 'pointerup' && document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest('button')).find((x) => x && box.contains(x)); if (b) b.click(); return; } // only pressed: that was for what lies below it
      if (d.hit) { if (d.moved && e.type === 'pointerup') o.onHit(d.now, true); else if (d.moved) { placeHit(); o.onHit(null, false); } else o.onSeek(peakTime(), true); } else if (e.type === 'pointerup') o.onSeek(S(M.clamp(xOf(e), 0, width)));
      if (e.pointerType !== 'mouse') ghost = -1;
      ui.poke();
    };
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    box.addEventListener('pointerleave', () => { if (!drag) { ghost = -1; ui.poke(); } });
    box.addEventListener('keydown', (e) => {
      if (!e.target.matches('.bm') || !/^Arrow/.test(e.key)) return;
      const k = lanes.findIndex((l) => l.row.contains(e.target)), side = { ArrowLeft: -1, ArrowRight: 1 }[e.key], row = $$('.bm', lanes[k].row);
      let to = side ? row[row.indexOf(e.target) + side] : null;
      if (!side) for (let j = k + (e.key === 'ArrowDown' ? 1 : -1); lanes[j] && !to; j += e.key === 'ArrowDown' ? 1 : -1) to = $$('.bm', lanes[j].row).reduce((a, b) => (a && Math.abs(a.dataset.b - e.target.dataset.b) <= Math.abs(b.dataset.b - e.target.dataset.b) ? a : b), null);
      e.preventDefault(); e.stopPropagation(); if (to) reach(to);
    });
    $('.tl-tabs', box).addEventListener('keydown', (e) => { // the arrow keys go from tab to tab
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key], all = Object.keys(MODES); if (!d) return;
      e.preventDefault(); e.stopPropagation(); setMode(all[(all.indexOf(mode) + d + all.length) % all.length]); $('.tl-tabs [aria-selected=true]', box).focus();
    });
    const keys = (e, get, put, big) => { const d = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1 }[e.key]; if (d && song) { e.preventDefault(); e.stopPropagation(); put(get() + d * (e.shiftKey ? big : big / 5)); } };
    ruler.addEventListener('keydown', (e) => keys(e, () => (live() ? player.position() : 0), (s) => o.onSeek(M.clamp(s, 0, song.duration - 0.1)), 10));
    hit.addEventListener('keydown', (e) => keys(e, peakTime, (s) => { s = Math.round(M.clamp(s, 3, M.lastHit(song.duration)) * 10) / 10; placeHit(s); o.onHit(s, true); }, 1));
    ['state', 'loop', 'track', 'volume'].forEach((ev) => now.on(ev, state));
    setMode(mode);
    new ResizeObserver(() => { const w = waveBox.clientWidth, h = mode === 'mix' ? $('.lane', box).clientHeight : waveBox.clientHeight; if (w && (Math.abs(w - width) > 0.5 || h !== tall)) { width = w; tall = h; layout(); if (song) show(song, t, mix); } }).observe(box);
    ui.painters.add(frame);
    /** A moment that is being looked for elsewhere (an edge in the song order): a thin line over the song, with words. null: gone. */
    function point(s, say) { const on = s != null && !!song; ghost = on ? M.clamp(X(s), 0, width) : -1; ghostEl.classList.toggle('told', on); if (on) { ghostEl.hidden = false; ghostEl.dataset.t = say; ghostEl.style.setProperty('--max', `${Math.floor(width)}px`); const long = Math.ceil(parseFloat(getComputedStyle(ghostEl, '::after').width)) || 0, room = width - ghost; /* beside the line where there is room, or else moved so that all of it can be read */ ghostEl.style.setProperty('--at', `${Math.round(room >= long + 6 ? 6 : ghost >= long + 6 ? -long - 6 : Math.max(-ghost, room - long))}px`); } ui.poke(); }
    return { show, point, setMix(m) { mix = m; remix(); if (mode === 'fx' && song) panels.fx.show(); }, fx: panels.fx, toggle(p) { setMix((m) => { m.muted[p] = !m.muted[p]; m.solo = m.lone = null; }); }, film, setMode, get mode() { return mode; }, sections: () => secs, peakTime, resetHit: placeHit, get song() { return song; } };
  }
  MG.timeline = timeline; MG.timeline.sectionsOf = sectionsOf; MG.timeline.leadOf = leadOf; MG.timeline.TAKES = TAKES;
})();
