/* Create: the brief on the left, the score on the right.
   Every control changes the current track at once: the score is rewritten while you drag, and the new recording takes
   over at the same spot a second or two later. Each change is kept as a version you can go back to. */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, C = MG.CINE, now = MG.now, player = now.player, ui = MG.ui, { esc, $, $$ } = ui, { icon } = MG;
  const BRIEF = 'bgm.brief.v1', STUDIO = 'bgm.studio.v1', SAVED = 'bgm.savedLengths.v1', MAX = 12;
  const ENERGY = MG.energyPanel.NAMES;
  const CHIPS = [15, 30, 60, 90, 120, 180];
  const SCALES = { '': 'Auto', major: 'Major (bright)', minor: 'Minor (dark)', dorian: 'Dorian (soulful)', mixolydian: 'Mixolydian (sunny, bluesy)', lydian: 'Lydian (dreamy)', phrygian: 'Phrygian (tense, exotic)' };
  const STARTS = MG.FORM.STARTS, START_SAY = { cold: 'Everyone plays from the first second', beat: 'The drums alone, then everyone', riff: 'The main riff, then the tune', hook: 'The tune on its own, then everyone', hit: 'One big hit, then the music', tease: 'Behind a filter that opens up', short: 'A few quieter seconds', slow: 'Grows for ten seconds or so' };
  const ENDINGS = { natural: 'Rings out', stinger: 'Final hit', fade: 'Fades out' }, ENDING_SAY = { natural: 'The last chord dies away by itself', stinger: 'Everyone stops on one big hit', fade: 'Gets softer until it’s gone' };
  // what the buttons for turning a song into something else are called, the most asked for first
  const TURNS = { action: 'Fast-paced', chill: 'Chill', cinematic: 'Cinematic', epic: 'Epic', suspense: 'Suspense', launch: 'Trailer', podcast: 'Podcast trailer', upbeat: 'Upbeat', hiphop: 'Hip-hop', afro: 'Afrobeats', travel: 'Summer', corporate: 'Inspiring', wedding: 'Romantic', fitness: 'Workout', gaming: 'Gaming', kids: 'Funny', realestate: 'Luxury', tech: 'Tech', fashion: 'Fashion', food: 'Cooking', docu: 'Documentary', talking: 'Talking head' };
  const KEYS = ['C', 'C♯ / D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const blank = () => ({ style: 'upbeat', flavor: null, bpm: null, energy: null, duration: 60, frameRate: 30, key: null, scale: null, ending: 'auto', intro: null, lift: false, shape: null, form: null, order: null, start: null, lead: null, hit: null, off: [], say: '' });
  let el, tl, row, B = blank(), V = [], cur = -1, past = [], future = [], note = '';
  let saved = M.cleanChain ? M.store.get(SAVED, []).filter((x) => x && Number.isFinite(+x.duration)).map((x) => ({ duration: M.fitLength(x.duration, M.fpsOf(x.frameRate)), frameRate: M.fpsOf(x.frameRate) })) : [];
  const T = () => (cur >= 0 ? V[cur].t : null), mix = () => (cur >= 0 ? V[cur].mix : null);
  const live = () => !!T() && now.is(T().id);

  // ------------------------------------------------------------------ remembered between visits
  const keep = () => M.soon('studio', () => {
    M.store.set(BRIEF, B);
    M.store.set(STUDIO, { cur, v: V.map((x) => ({ t: M.slim(x.t), mix: M.plainMix(x.mix) ? undefined : x.mix, label: x.label, kind: x.kind, home: x.home, brief: x.brief })) });
  });
  function restore() {
    const b = M.store.get(BRIEF, null), old = !b && M.store.get('bgm.settings.v3', null);
    if (b) Object.assign(B, b); else if (old) Object.assign(B, { style: old.style, flavor: old.flavorLock, bpm: old.bpm, energy: old.energyAuto === false ? old.energy : null, duration: old.duration, frameRate: old.frameRate, key: old.key, scale: old.scale, ending: old.ending, intro: old.intro, lift: old.lift, shape: old.shape, lead: old.lead });
    if (!MG.STYLES[B.style]) B.style = 'upbeat';
    if (B.flavor != null && !MG.STYLES[B.style].flavors[B.flavor]) B.flavor = null;
    B.frameRate = M.fpsOf(B.frameRate); B.duration = M.fitLength(B.duration, B.frameRate, 60);
    const s = M.store.get(STUDIO, null), last = !s && M.store.get('bgm.lastTrack.v1', null);
    if (s) M.store.drop('bgm.lastTrack.v1'); // from an earlier version, and already taken over
    if (s && s.v) { V = s.v.map((x) => ({ t: M.revive(x.t), mix: M.cleanMix(x.mix), label: x.label, kind: x.kind, home: x.home, brief: Object.assign(blank(), x.brief) })).filter((x) => x.t); cur = Math.min(V.length - 1, Math.max(0, s.cur)); } else if (last && last.settings && MG.STYLES[last.settings.style]) { const t = M.track(last.settings); V = [{ t, mix: M.cleanMix(last.mix), label: 'Original', brief: briefOf(t) }]; cur = 0; }
    if (!V.length) { cur = -1; B.order = null; }
  }
  /** The controls that belong to a track that came from somewhere else. */
  const briefOf = (t) => { const s = t.settings, e = M.energyOf(s.style, s.flavor); return Object.assign(blank(), { style: s.style, flavor: s.flavor, energy: s.energy === e ? null : s.energy, duration: s.duration, frameRate: s.frameRate, key: s.key, scale: s.scale, ending: s.ending, intro: s.intro, lift: s.lift, shape: s.engine < M.FORMS && s.shape === MG.FORM.first(s) ? null : s.shape, form: s.form, order: s.order, start: s.start, lead: s.lead, hit: s.hit }); };

  // ------------------------------------------------------------------ tracks and versions
  const snapshot = () => { past.push({ V: V.slice(), cur, B: Object.assign({}, B, V[cur] && V[cur].brief, { say: B.say, off: B.off }) }); // the settings this version was written with, not the one that is being changed right now
    if (past.length > 60) past.shift(); future = []; };
  function begin(t, m, brief) { V = [{ t, mix: m, label: 'Original', brief }]; cur = 0; past = []; future = []; note = ''; }
  /** The speed that Auto stands for. A song built like another one goes at a speed at which its sections fit. */
  const speed = (style, flavor, avoid) => (B.form ? M.fitBpm(style, flavor, B.form, B.duration) : M.pickBpm(style, flavor, avoid));
  /** A brand-new track from the brief. An order that somebody gave to the sections belongs to that one song: a new one gets its own. */
  function compose() {
    B.order = null;
    const same = T() && T().settings.style === B.style ? T().settings : null, flavor = B.flavor != null ? B.flavor : M.nextFlavor(B.style, same ? same.flavor : null);
    const t = M.track({ style: B.style, flavor, seed: M.randSeed(), bpm: B.bpm != null ? B.bpm : speed(B.style, flavor, same ? same.bpm : null), energy: B.energy != null ? B.energy : M.energyOf(B.style, flavor), duration: B.duration, frameRate: B.frameRate, key: B.key, scale: B.scale, ending: B.ending, intro: B.intro, lift: B.lift, shape: B.shape, form: B.form, start: B.start, lead: B.lead, hit: B.hit });
    begin(t, M.newMix(B.off), Object.assign({}, B));
    view('track'); draw(); keep();
    now.open(t, { mix: mix(), queue: [t] });
  }
  /** Work on a track from Discover, the Library or a link. */
  function open(t, m) {
    if (T() && T().id === t.id) { // the song that is open already: a link can still bring other levels and effects for it
      const x = m && M.cleanMix(m);
      if (x && JSON.stringify(x) !== JSON.stringify(M.cleanMix(mix()))) { snapshot(); V = V.slice(); V[cur] = Object.assign({}, V[cur], { mix: x }); if (el) { tl.setMix(mix()); $('[data-w=undo]', el).disabled = false; $('[data-w=redo]', el).disabled = true; } keep(); }
      view('track'); return;
    }
    B = Object.assign(briefOf(t), { say: B.say });
    begin(t, m ? M.cleanMix(m) : now.mixOf(t.id), Object.assign({}, B));
    view('track'); if (el) draw(); keep();
  }
  /** With a video, sound effects stay at their second of it; without one they follow the music. */
  const filmed = () => !!(MG.video && MG.video.on);
  /** Another set of sound effects on the current version. */
  function dress(list) {
    snapshot(); V = V.slice(); V[cur] = Object.assign({}, V[cur], { mix: Object.assign(M.cleanMix(mix()), { fx: list }) });
    tl.setMix(mix()); if (live()) now.setMix(mix()); else M.lib.setMix(T(), mix());
    $('[data-w=undo]', el).disabled = false; $('[data-w=redo]', el).disabled = true; keep();
  }
  /** The same song once more with other effects on it, as a version of its own: both stay, to compare. */
  function dressNew(list, label) {
    if (!label) label = 'Effects ' + (1 + Math.max(1, ...V.map((x) => +(/^Effects (\d+)$/.exec(x.label) || [])[1] || 0)));
    snapshot(); add({ t: T(), mix: Object.assign(M.cleanMix(mix()), { fx: list }), label, kind: null, home: V[cur].home, brief: Object.assign({}, V[cur].brief) }); note = ''; take(T()); ui.toast.clear();
    const row = $('.vers', el), b = $('[aria-pressed=true]', row);
    if (ui.narrow()) ui.toast(`Version ${cur + 1}, “${label}”. The one before is further down, under Versions.`, { act: { label: 'Undo', fn: undo } }); else { row.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); if (b) b.classList.add('fresh'); }
  }
  /** One more version. When there are too many, the oldest after the original goes. */
  const add = (v) => { V = V.concat(v); if (V.length > MAX) V = [V[0]].concat(V.slice(2)); cur = V.length - 1; };
  /** Puts a sound effect on a song: from the Effects page. */
  function addFx(t, c) { if (!T() || T().id !== t.id) open(t); ui.go('create'); view('track'); tl.setMode('fx'); tl.fx.put(c); ui.toast(`Added to ${t.name}. Drag it to where it should land.`); }
  /** Puts all the effects of a stack on a song: each stays a clip of its own, in the same places around the moment they land on. */
  function addStack(t, l) { if (!T() || T().id !== t.id) open(t); ui.go('create'); view('track'); tl.setMode('fx'); const at = tl.fx.putAll(l); if (at != null) ui.toast(`Added ${l.length} ${l.length === 1 ? 'effect' : 'effects'} to ${t.name}, around ${M.fmtTenths(at)}`, { act: { label: 'Undo', fn: undo } }); }
  /** Rewrites the current track with some settings changed. kind: moving the same control again replaces the last version. play: also if it was paused. */
  function edit(change, label, kind, play, from) { // from: which section of the song each new one was, if they were put in another order
    const was = T();
    if (!was) return;
    const s = M.norm(Object.assign({}, was.settings, change));
    if (M.codeOf(s) === was.id) { draw(); return; }
    const named = was.name !== M.song(was.settings).name ? was.name : null, t = M.track(s, Object.assign({ label, family: V[0].t.id }, named ? { name: named } : null));
    snapshot();
    const v = { t, mix: M.moveCut(mix(), M.song(was.settings), M.song(t.settings), filmed(), from), label, kind, brief: Object.assign({}, B) }, again = kind && cur > 0 && V[cur].kind === kind && cur === V.length - 1, all = V.filter((x) => x.t.id === t.id), fx = JSON.stringify(v.mix.fx), twin = V.indexOf(all.length > 1 ? all.find((x) => JSON.stringify(x.mix.fx) === fx) : all[0]); // the same song may be there more than once, with other effects
    if (twin >= 0) { V = V.slice(); V[twin] = Object.assign({}, V[twin], { mix: v.mix }); cur = twin; } else if (again) { V = V.slice(0, cur).concat(v); } else add(v);
    take(was, play);
  }
  /** Show the current version, and let it take over from the one that was playing. */
  function take(was, play) {
    if (was && T() && was.id === T().id) { draw(); keep(); if (live()) now.setMix(mix()); else M.lib.setMix(T(), mix()); return; } // the same song: only what lies on it is different
    const mine = was && now.is(was.id), busy = player.playing;
    draw(); keep();
    now.open(T(), { mix: mix(), keep: mine, play: play || (mine ? busy : !busy && !now.track ? false : true), queue: [T()] });
    if (was) M.lib.moved(was.id, T(), mix());
  }
  function choose(i) { if (i === cur || !V[i]) return; const was = T(); snapshot(); cur = i; B = Object.assign({}, V[i].brief, { say: B.say }); note = ''; take(was); }
  /** The same song in another style: its tune, chords, key and name stay, everything around them changes.
      Without a flavor: the style of that category that suits it best, or the next one if it is in that category already. */
  function turnInto(style, flavor) {
    const s = T().settings, any = flavor == null;
    if (any) { const list = M.turnsTo(s, style), i = s.style === style ? list.indexOf(s.flavor) : -1; flavor = list[(i + 1) % list.length]; }
    Object.assign(B, { style, flavor: any ? null : flavor, bpm: null, energy: null, lead: null, scale: null }); note = '';
    player.unlock();
    edit(Object.assign(M.turned(s, style, flavor), { shape: B.shape, form: B.form, order: B.order, start: B.start }), MG.flavored(style, flavor).fname, null, true);
    if (!turnInto.said) { turnInto.said = true; ui.toast('The same tune in a new style. The original is still there, under Versions.'); }
  }
  /** Asks which style, for a track on any page. */
  function turn(t) {
    const { style, flavor } = t.settings;
    pickStyle({ title: `Turn “${t.name}” into`, say: 'It keeps its tune, its chords and its length.', any: ['Best match', 'The style that suits it most'], style, flavor, pick(k, f) { if (!T() || T().id !== t.id) open(t); ui.go('create'); view('track'); turnInto(k, f); } });
  }
  /** The same tune, chords and switched-off boxes, with the drums, the bass and the sound that new songs get. The one it comes from stays as it is. */
  const canRenew = (t) => t.settings.engine >= M.FORMS && t.settings.engine < M.NOW;
  function renew(t) {
    if (!canRenew(t)) return; if (!T() || T().id !== t.id) open(t); ui.go('create'); view('track'); player.unlock();
    edit({ engine: M.NOW }, 'Newer sound', null, true); ui.toast('Newer sound. The one you had is still there, under Versions.');
  }
  function undo(back = true) {
    const from = back ? past : future, to = back ? future : past;
    if (!from.length) return;
    const was = T(), s = from.pop();
    to.push({ V, cur, B: Object.assign({}, B) }); ({ V, cur } = s); B = Object.assign({}, s.B, { say: B.say }); note = '';
    take(was);
  }

  // ------------------------------------------------------------------ the brief
  /** What "Auto" stands for in the current track. */
  function settle(p) {
    const s = T() ? T().settings : null, o = Object.assign({}, p);
    if (['shape', 'form', 'order', 'start'].some((k) => k in p)) Object.assign(o, { engine: s && s.engine >= M.FORMS ? s.engine : M.NOW, shape: B.shape, form: B.form, order: B.order, start: B.start }); // a track from an earlier version gets this version's forms with its new one
    if (!s) return o;
    if (p.form && B.bpm == null) o.bpm = speed(s.style, s.flavor);
    if ('bpm' in p && p.bpm == null) { const a = V[0].t.settings; o.bpm = s.theme ? M.turned(s, s.style, s.flavor).bpm : a.style === s.style && a.flavor === s.flavor ? a.bpm : speed(s.style, s.flavor); }
    if ('energy' in p && p.energy == null) o.energy = M.energyOf(s.style, s.flavor);
    if ('scale' in p) Object.assign(o, M.scaled(s, p.scale));
    return o;
  }
  function change(p, label, kind) { Object.assign(B, p); note = ''; paintBrief(); keep(); if (T()) edit(settle(p), label, kind); }
  // while a control moves, the score is rewritten and drawn, but nothing is recorded yet
  let trying = null, wait = 0, cost = 30;
  function draft(p) {
    if (!T()) return;
    trying = M.norm(Object.assign({}, T().settings, p));
    if (wait) return;
    wait = setTimeout(() => {
      wait = 0; if (!trying) return;
      const t0 = performance.now(), x = M.draft(trying);
      if (x) tl.show(x, Object.assign({}, T(), { settings: trying }), M.moveCut(mix(), M.song(T().settings), x, filmed()), true);
      cost = M.clamp((performance.now() - t0) * 1.3, 16, 400); trying = null;
    }, cost);
  }
  const settled = () => { trying = null; clearTimeout(wait); wait = 0; };

  /** A new length. Longer keeps the music as it is and carries on; rewrite composes the whole piece for the new length. */
  function setLength(d, fps, rewrite) {
    fps = M.fpsOf(fps || B.frameRate); d = M.fitLength(d, fps);
    B.duration = d; B.frameRate = fps;
    if (B.hit != null && B.hit > d - 4) B.hit = null;
    const t = T(), s = t && t.settings;
    note = '';
    if (!t) { paintBrief(); keep(); return; }
    const longer = d > s.duration + 1e-3 && !rewrite && !s.order; // sections that somebody arranged grow with the song
    edit(longer ? { duration: d, frameRate: fps, hit: B.hit, extensionChain: s.extensionChain.concat({ duration: s.duration, frameRate: s.frameRate }), curve: MG.FORM.moveCurve(s.curve, s.duration, d, (x) => x, s.duration) } : M.kept(s, { duration: d, frameRate: fps, hit: B.hit, extensionChain: [], curve: s.curve }), M.fmtLen(d, fps), 'length');
    note = longer ? 'longer' : ''; paintBrief();
  }
  /** A length, a frame rate and maybe a big moment all at once: to fit a piece of somebody's edit. */
  function fit({ duration, frameRate, hit = null }) {
    const fps = M.fpsOf(frameRate), d = M.fitLength(duration, fps), at = hit != null && hit >= 3 && hit <= M.lastHit(d) ? Math.round(hit * 10) / 10 : null;
    Object.assign(B, { duration: d, frameRate: fps, hit: at }); note = '';
    if (T()) edit(M.kept(T().settings, { duration: d, frameRate: fps, hit: at, extensionChain: [] }), at != null ? `${M.fmtLen(d, fps)}, moment at ${M.fmtTenths(at)}` : M.fmtLen(d, fps), 'fit');
    paintBrief(); keep(); return { duration: d, hit: at };
  }
  /** The song once more with its sections in the order and with the lengths of the row above the timeline (order.js). Boxes that are off, effects and the energy curve go along with their sections. */
  function reorder({ order, from, more, hit, lock }) {
    const s = T().settings, bpm = M.song(s).bpm, held = MG.FORM.readOrder(s.order) || {}, home = V[cur].home || T().id, spans = (x) => x.sections.map((q, i, all) => [i ? q.time : 0, all[i + 1] ? all[i + 1].time : x.duration]), d = more ? M.fitLength(s.duration + more, s.frameRate) : s.duration;
    const o = M.arranged(s, { engine: s.engine >= M.FORMS ? s.engine : M.NOW, order, form: null, start: null, intro: null, hit, duration: d, extensionChain: [], curve: null }, from);
    if (s.curve) o.curve = MG.FORM.curveBy(s.curve, spans(M.song(s)), spans(M.song(M.norm(Object.assign({}, s, o)))), from);
    Object.assign(B, { order, form: null, start: null, intro: null, hit, duration: d }); note = '';
    player.unlock(); edit(o, 'New order', null, true, from); if (T().id !== home) { V = V.slice(); V[cur] = Object.assign({}, V[cur], { home }); } // home: the version it was arranged from
    const now = M.song(T().settings).bpm, other = Math.round(now) !== Math.round(bpm), pace = Math.abs(now / bpm - 1) < 0.0015 ? 'Its speed is the same as before.' : `The song now plays ${now > bpm ? 'faster' : 'slower'} for it: ${other ? `${Math.round(now)} BPM, it was ${Math.round(bpm)}` : 'by less than 1 BPM'}.`;
    if (lock && (lock.fresh || other)) { reorder.said = true; ui.toast(`Done: ${lock.name} starts exactly at ${M.fmtTenths(lock.t)}. ${pace}`, { ms: 9000, act: { label: 'Undo', fn: undo } }); } // an edge that was locked to a second
    else if (held.pin && !lock && other) ui.toast(`Written again at its own speed: ${Math.round(now)} BPM, it was ${Math.round(bpm)}.`); else if (!reorder.said) { reorder.said = true; ui.toast('Written again in your order. The one before is still there, under Versions.'); }
  }
  /** Back to the sections the song came with: to the version that was arranged, or, if that isn't here, this one written in its own order. */
  function unorder() {
    const all = V.map((x, i) => i).filter((i) => V[i].t.id === V[cur].home), i = all.filter((k) => k < cur).pop(), at = i != null ? i : all[0];
    if (at != null && !(filmed() && V[at].t.settings.duration !== T().settings.duration)) choose(at);
    else { Object.assign(B, { order: null, form: null, start: null, intro: null }); note = ''; edit(M.unordered(T().settings), 'Original order'); }
    ui.toast('The order this song came with. Yours is still there, under Versions.', { act: { label: 'Undo', fn: undo } });
  }
  function describe(text) {
    text = text.trim();
    const out = $('.say-out', el);
    B.say = text; $('.say textarea', el).value = text;
    if (!text) { $('.say textarea', el).focus(); return; }
    const d = MG.describe(text);
    if (!d.styles && !d.said.length) { out.textContent = 'I don’t know those words yet. Try a mood, a place or an instrument, like “happy ukulele for a cooking video”.'; view('brief'); return; }
    const styles = d.styles || [{ style: B.style, flavor: B.flavor }];
    describe.n = describe.last === text ? (describe.n + 1) % styles.length : 0; describe.last = text; // pressing again tries the next best style
    const p = styles[describe.n], f = MG.flavored(p.style, p.flavor || 0), e = M.energyOf(p.style, p.flavor);
    Object.assign(B, blank(), { style: p.style, flavor: p.flavor, duration: MG.video && MG.video.on ? B.duration : d.duration || B.duration, frameRate: B.frameRate, say: text, scale: d.scale || null, ending: d.ending || 'auto', shape: d.shape || null, form: d.shape ? null : B.form, start: d.start || null, lead: d.lead || null, energy: d.push ? M.clamp(e + d.push, 1, 10) : null, bpm: d.bpm || (d.pace ? (d.pace > 0 ? f.bpm[1] : f.bpm[0]) : null), off: d.mute });
    paintBrief(); compose();
    out.textContent = [p.flavor == null ? f.name : f.fname].concat(d.said, B.form ? 'built like your picture' : []).join(' · ') + (styles.length > 1 ? '. Press again for a different take.' : '');
  }

  /** A new song that is built like the one on a picture (blueprint.js). A video that is there keeps its length. */
  function fromForm(p) {
    if (p.style !== B.style || p.flavor !== B.flavor) B.energy = null;
    Object.assign(B, { style: p.style, flavor: p.flavor, form: p.form, order: null, shape: null, start: null, intro: null, hit: null, bpm: null, duration: MG.video && MG.video.on ? B.duration : p.duration });
    player.unlock(); compose();
  }
  const FROM = 'From a picture', MINE = 'Your own order';

  const styleArt = (style, flavor) => { const t = M.catalogue().find((x) => x.settings.style === style && x.settings.flavor === (flavor || 0)); return MG.cover.art(t ? t.art : { style, flavor: flavor || 0, seed: 7 }); };
  const fill = (r) => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min)) * 100 + '%');
  const setText = (sel, a, b) => { $(sel, el).innerHTML = `${esc(a)}${b ? ` <small>${esc(b)}</small>` : ''}`; };
  function paintBrief() {
    const st = MG.STYLES[B.style], t = T(), s = t && t.settings;
    $('.pickst', el).innerHTML = `<span class="mini">${s && s.style === B.style && (B.flavor == null || B.flavor === s.flavor) ? MG.cover.art(t.art) : styleArt(B.style, B.flavor)}</span><span><b>${B.flavor != null ? esc(MG.flavored(B.style, B.flavor).fname) : s && s.style === B.style ? esc(t.styleName) + ' <small>Auto</small>' : 'Any style'}</b><small>${esc(st.name)}</small></span>${icon('down')}`;
    // length
    const at = (x) => Math.abs(x - B.duration) < 1e-3, own = saved.filter((x) => !CHIPS.includes(x.duration));
    $('.lens', el).innerHTML = CHIPS.map((c) => `<button data-len="${c}" aria-pressed="${at(c)}">${M.fmt(c)}</button>`).join('') + own.map((x) => `<button data-len="${x.duration}" data-fps="${x.frameRate}" aria-pressed="${at(x.duration)}">${M.fmtLen(x.duration, x.frameRate)}</button>`).join('') + `<button data-custom aria-haspopup="true" aria-pressed="${!CHIPS.some(at) && !own.some((x) => at(x.duration))}">${CHIPS.some(at) || own.some((x) => at(x.duration)) ? 'Other…' : M.fmtLen(B.duration, B.frameRate)}</button>`;
    $('.len-note', el).innerHTML = note === 'longer' ? 'The start stays as it is and the music carries on. <button data-rewrite>Rewrite all of it instead</button>' : '';
    // energy and speed
    const e = B.energy != null ? B.energy : s ? s.energy : M.energyOf(B.style, B.flavor), er = $('#energy', el), br = $('#bpm', el), f = MG.flavored(B.style, B.flavor != null ? B.flavor : s && s.style === B.style ? s.flavor : 0), bpm = B.bpm != null ? B.bpm : s && s.style === B.style ? t.bpm : Math.round((f.bpm[0] + f.bpm[1]) / 2);
    if (document.activeElement !== er || !er.matches(':active')) er.value = e; fill(er); setText('.v-energy', ENERGY[er.value], B.energy == null ? 'Auto' : ''); $('[data-auto=energy]', el).hidden = B.energy == null;
    if (document.activeElement !== br || !br.matches(':active')) br.value = bpm; fill(br); setText('.v-bpm', br.value + ' BPM', B.bpm == null ? 'Auto' : ''); $('[data-auto=bpm]', el).hidden = B.bpm == null;
    // start, ending, shape, lead, big moment
    const x = t && M.song(s), pick = (k, label, set, now) => { $('.b-' + k, el).innerHTML = `<span><small>${label}${!set && now ? '<i>Auto</i>' : ''}</small><b>${esc(set || now || 'Auto')}</b></span>${icon('down')}`; };
    pick('start', 'Start', STARTS[B.start], x && STARTS[x.start]); pick('ending', 'Ending', ENDINGS[B.ending], x && ENDINGS[x.ending]);
    pick('shape', 'Shape', B.order ? MINE : B.form ? FROM : C.SHAPES[B.shape], t && (s.order ? MINE : s.form ? FROM : C.SHAPES[t.shape])); pick('lead', 'Lead', C.LEADS[B.lead], x && MG.timeline.leadOf(x));
    const hit = $('#hit', el); if (document.activeElement !== hit) hit.value = B.hit != null ? M.fmtTenths(B.hit) : '';
    hit.placeholder = t && t.peak != null ? `Auto, ${M.fmtTenths(t.peak)}` : 'Auto'; $('[data-auto=hit]', el).hidden = B.hit == null;
    // more
    const ir = $('#intro', el); if (!ir.matches(':active')) ir.value = B.intro == null ? -1 : B.intro; fill(ir); setText('.v-intro', ir.value < 0 ? 'Auto' : +ir.value ? ir.value + ' seconds' : 'None'); $('[data-auto=intro]', el).hidden = B.intro == null;
    $('#key', el).value = B.key == null ? '' : B.key; $('#scale', el).value = B.scale || ''; $('#lift', el).checked = B.lift;
    $$('[data-off]', el).forEach((b) => b.setAttribute('aria-pressed', !B.off.includes(b.dataset.off)));
    if (document.activeElement !== $('#seed', el)) $('#seed', el).value = s ? s.seed : '';
    $('#seed', el).disabled = !s;
    $('.goes', el).textContent = t ? pairs(t) : '';
    const n = [B.intro != null, B.key != null, !!B.scale, B.lift, B.off.length].filter(Boolean).length;
    $('.more-n', el).textContent = n || '';
  }
  /** Keys that sit well next to this one, for cutting several tracks together. */
  function pairs(t) {
    const N = MG.T.NOTE_NAMES, k = N.indexOf(t.key), at = (i, m) => N[(k + i) % 12] + (m ? ' minor' : ' major');
    return k < 0 ? '' : `This track is in ${t.keyName}. Tracks in ${(t.minor ? [at(3), at(7, 1), at(5, 1)] : [at(9, 1), at(7), at(5)]).join(', ').replace(/, ([^,]*)$/, ' or $1')} blend smoothly with it.`;
  }

  // ------------------------------------------------------------------ the right side
  const LABELS = { calmer: 'Calmer', bigger: 'Bigger', slower: 'Slower', faster: 'Faster', darker: 'Darker', brighter: 'Brighter' };
  function draw() {
    if (!el) return;
    const t = T();
    paintBrief();
    $('.desk', el).hidden = !t; $('.start', el).hidden = !!t;
    if (!t) { drawStart(); return; }
    const s = t.settings;
    $$('.turns [data-turn]', el).forEach((b) => { const on = b.dataset.turn === s.style; b.setAttribute('aria-pressed', on); b.title = on ? `Another ${TURNS[s.style].toLowerCase()} version of this song` : 'The same tune, played like this'; });
    $('.desk-h .cov', el).innerHTML = MG.cover.art(t.art);
    $('.desk-h h1', el).textContent = t.name;
    $('.desk-h p', el).innerHTML = [`<button data-w="style">${esc(t.styleName)}</button>`, `${t.bpm} BPM`, esc(t.keyName + (M.song(s).lift ? ' ↑' : '')), M.fmtLen(s.duration, s.frameRate)].map((x) => (x[0] === '<' ? x : `<span>${x}</span>`)).join('');
    $('.desk', el).style.setProperty('--tint', MG.cover.tint(t.art, '#111112'));
    tl.show(M.song(s), t, mix()); row.show(M.song(s), t, V[0].t.id);
    hearts(); undos();
    const major = !t.minor;
    $('.tweaks div', el).innerHTML = Object.entries(LABELS).map(([k, l]) => `<button data-tweak="${k}"${(k === 'calmer' && s.energy <= 1) || (k === 'bigger' && s.energy >= 10) || (k === 'slower' && s.bpm <= 50) || (k === 'faster' && s.bpm >= 180) || (k === 'darker' && !major) || (k === 'brighter' && major) ? ' disabled' : ''}>${l}</button>`).join('') + `<button data-tweak="style" title="The same tune in the next style of this kind">${icon('turn')}Another style</button><button data-tweak="tune" title="A different tune in this style">${icon('dice')}New tune</button>`;
    $('.vers', el).hidden = V.length < 2;
    $('.vers ol', el).innerHTML = V.map((v, i) => `<li><button data-v="${i}" aria-pressed="${i === cur}" title="${i === cur ? 'You’re on this version' : 'Switch to this version. It takes over at the same spot'}"><small>${i + 1}</small>${esc(v.label)}</button></li>`).join('');
    const on = $('.vers [aria-pressed=true]', el); if (on && V.length > 1) { const box = $('.vers ol', el); box.scrollLeft = on.offsetLeft - box.clientWidth / 2; }
    if (MG.video) MG.video.sync();
  }
  const undos = () => { $('[data-w=undo]', el).disabled = !past.length && !row.canUndo; $('[data-w=redo]', el).disabled = !future.length && !row.canRedo; };
  function hearts() { const t = T(); if (!t || !el) return; const s = M.lib.isSaved(t.id), b = $('[data-w=heart]', el); b.innerHTML = icon(s ? 'hearted' : 'heart'); b.setAttribute('aria-pressed', s); b.title = s ? 'In your library' : 'Save to library'; }
  let started = false;
  function drawStart() {
    if (started) return; started = true;
    // two groups of twelve, so that every row is full; the last two are single styles that people often look for
    const card = (k, f, name, say) => `<button data-start="${k}"${f != null ? ` data-f="${f}"` : ''}>${styleArt(k, f != null ? f : k === 'cinematic' ? 6 : 0)}<b>${esc(name)}</b><small>${esc(say)}</small></button>`, of = (list) => list.split(' ').map((k) => card(k, null, MG.STYLES[k].name, MG.STYLES[k].blurb)).join('');
    $('.start', el).innerHTML = `<h1>What are you making?</h1><p>Pick one and a track is written for it straight away. You can change everything afterwards.</p><button class="frompic" data-picture>${MG.blueprint.example()}<span><b>Or start from a song you like</b><small>Share a picture of its waveform. The new song is built the same way.</small></span></button><h2>For a video</h2><div class="cards">${of('podcast action talking tech realestate wedding fitness food fashion gaming docu kids')}</div><h2>By sound</h2><div class="cards">${of('launch upbeat chill epic cinematic travel suspense hiphop afro corporate')}${card('launch', 4, 'Rock', 'Big guitars, stadium drums')}${card('action', 4, 'Drum & bass', 'Racing breakbeats, deep bass')}</div>`;
  }
  function tweak(k) {
    const t = T(), s = t.settings, e = (d) => { B.energy = M.clamp(s.energy + d, 1, 10); return { energy: B.energy }; }, b = (f) => { B.bpm = M.clamp(Math.round(s.bpm * f), 50, 180); return { bpm: B.bpm }; };
    const c = (x) => { const was = s.theme && MG.THEME.read(s.theme).src.mode; B.scale = was && MG.THEME.bright(was) === (x === 'major') ? null : x; return M.scaled(s, B.scale); }; // a song that was bright to begin with gets its own scale back
    note = '';
    if (k === 'style') { turnInto(s.style); return; }
    if (k === 'tune') { newTune(M.randSeed()); return; }
    edit({ calmer: () => e(-2), bigger: () => e(2), slower: () => b(0.92), faster: () => b(1.08), darker: () => c('minor'), brighter: () => c('major') }[k](), LABELS[k]);
  }
  /** Another tune and other chords in the same style. */
  const newTune = (seed, label = 'New tune') => edit({ engine: M.NOW, seed, theme: null, reseed: null }, label); // a new tune gets this version's sound, whatever it replaces
  function newTake(part, label) {
    const s = T().settings, reseed = Object.assign({}, s.reseed), heard = (x) => JSON.stringify([x.events.filter((e) => e.part === part), part === 'extras' ? x.sig : 0]), was = heard(M.song(s));
    for (let k = 0; k < 12; k++) { // the next take that isn't in the list yet and really sounds different
      reseed[part] = ((reseed[part] || 0) % 35) + 1;
      const next = M.norm(Object.assign({}, s, { reseed: Object.assign({}, reseed) }));
      if (!V.some((v) => v.t.id === M.codeOf(next)) && heard(M.song(next)) !== was) { edit({ reseed: next.reseed }, label); return; }
    }
    ui.toast(`The ${M.LANES[part].toLowerCase()} can’t change much in this style. Try “Another style”.`);
  }
  function play() { const t = T(); if (!t) return; player.unlock(); if (live()) player.toggle(); else now.open(t, { mix: mix(), queue: [t] }); }
  function seek(s, andPlay, still) {
    const t = T();
    if (!live()) { now.open(t, { mix: mix(), queue: [t], at: s, play: !still, idle: still }); return; }
    player.unlock(); player.seek(s); if (andPlay && !player.playing) player.play();
  }
  /** The left side can be folded away, for more room to work. */
  function fold(on) { if (on == null) on = !!M.store.get('bgm.fold.v1', false); else M.store.set('bgm.fold.v1', on); el.classList.toggle('folded', on); const b = $('.fold', el), say = on ? 'Show the panel' : 'Hide the panel, for more room'; b.innerHTML = icon(on ? 'right' : 'left'); b.setAttribute('aria-expanded', !on); b.setAttribute('aria-label', say); b.title = say; ui.poke(); }
  /** Phones show one side at a time. */
  function view(v) { if (!el) return; el.dataset.view = v; M.store.set('bgm.view.v1', v); $$('.phone-tabs button', el).forEach((b) => b.setAttribute('aria-selected', b.dataset.view === v)); ui.poke(); }

  // ------------------------------------------------------------------ dialogs of the brief
  /** o: another place that wants a style: {style, flavor, pick(style, flavor)}. */
  function pickStyle(o) {
    const at = o || B;
    const d = ui.dialog(`<div class="pk-h"><div><h2>${esc((o && o.title) || 'Style')}</h2>${(o && o.say) || (!o && T()) ? `<p>${esc((o && o.say) || 'Your song keeps its tune and its chords.')}</p>` : ''}</div><input class="field" placeholder="Find a style, like “drill” or “sad”" aria-label="Find a style"></div><div class="pk"><nav>${[['mood', 'By sound'], ['video', 'For a video']].map(([g, l]) => `<h3>${l}</h3>` + MG.STYLE_ORDER.filter((k) => MG.STYLES[k].group === g).map((k) => `<button data-cat="${k}">${esc(MG.STYLES[k].name)}</button>`).join('')).join('')}</nav><div class="pk-g"></div></div>`, { cls: 'picker' });
    let cat = at.style;
    const tile = (k, i) => { const f = MG.flavored(k, i), [g, m] = M.tagsOf(k, i, true); return `<button data-k="${k}" data-f="${i}" aria-pressed="${k === at.style && i === at.flavor}">${styleArt(k, i)}<b>${esc(f.fname)}</b><small>${esc([...new Set(g.slice(0, 1).concat(m))].slice(0, 3).join(', '))}</small></button>`; };
    const show = () => {
      const q = $('input', d).value.trim().toLowerCase(), box = $('.pk-g', d);
      $$('nav button', d).forEach((b) => { if (!q && b.dataset.cat === cat) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      if (q) {
        const hits = MG.STYLE_ORDER.flatMap((k) => MG.STYLES[k].flavors.map((f, i) => [k, i])).filter(([k, i]) => { const [g, m] = M.tagsOf(k, i, true); return [MG.flavored(k, i).fname, MG.STYLES[k].name, ...g, ...m].join(' ').toLowerCase().includes(q); });
        box.innerHTML = hits.length ? hits.map((x) => tile(...x)).join('') : '<p class="none">No style by that name. Try a genre or a mood.</p>';
      } else box.innerHTML = `<button data-k="${cat}" data-f="" class="any" aria-pressed="${cat === at.style && at.flavor == null}"><span class="art">${icon('dice')}</span><b>${(o && o.any && o.any[0]) || 'Any style'}</b><small>${(o && o.any && o.any[1]) || 'A different one each time'}</small></button>` + MG.STYLES[cat].flavors.map((f, i) => tile(cat, i)).join('');
      box.scrollTop = 0;
    };
    show(); if (!M.TOUCH) $('input', d).focus();
    const sel = $('nav [aria-current]', d); if (sel) sel.scrollIntoView({ block: 'nearest', inline: 'center' });
    $('input', d).addEventListener('input', show);
    d.addEventListener('click', (e) => {
      const c = e.target.closest('[data-cat]'), s = e.target.closest('[data-k]');
      if (c) { cat = c.dataset.cat; $('input', d).value = ''; show(); } else if (s) { const f = s.dataset.f === '' ? null : +s.dataset.f; d.close(); if (o) o.pick(s.dataset.k, f); else if (T()) turnInto(s.dataset.k, f); else change({ style: s.dataset.k, flavor: f, bpm: null, energy: null }); }
    });
  }
  const listed = (k, name, names, say) => (b) => ui.menu(b, [{ label: 'Auto', hint: 'The style decides', on: !names[B[k]], act: () => change({ [k]: k === 'ending' ? 'auto' : null }, name + ': auto', k) }, ...Object.keys(names).map((id) => ({ label: names[id], hint: say[id], on: B[k] === id, act: () => change({ [k]: id }, names[id], k) }))], { label: name });
  const pickStart = listed('start', 'Start', STARTS, START_SAY), pickEnding = listed('ending', 'Ending', ENDINGS, ENDING_SAY);
  function pickShape(b) {
    const last = MG.blueprint.last(), form = B.form || (last && last.form);
    ui.menu(b, [B.order && { label: MINE, icon: 'timeline', hint: 'As in the row above the timeline', on: true, act() {} }, form && { label: FROM, hint: last && last.form === form ? last.hint : 'Built like another song', html: MG.formIcon(form), on: !!B.form, act: () => { if (!B.form) change({ form, order: null, shape: null, start: null, intro: null, hit: null }, FROM, 'shape'); } },
      { label: last ? 'Change what was read…' : 'From a picture…', icon: 'picture', act: () => MG.blueprint.open(null, true) }, null,
      { label: 'Auto', hint: 'The style decides', on: !B.shape && !B.form && !B.order, act: () => change({ shape: null, form: null, order: null }, 'Shape: auto', 'shape') }, ...M.SHAPE_IDS.map((id) => ({ label: C.SHAPES[id], html: MG.shapeIcon(id), on: !B.form && !B.order && B.shape === id, act: () => change({ shape: id, form: null, order: null }, C.SHAPES[id], 'shape') }))], { cls: 'shapes', label: 'How the track rises and falls' });
  }
  function pickLead(b) { ui.menu(b, [{ label: 'Auto', on: !B.lead, act: () => change({ lead: null }, 'Lead: auto', 'lead') }, ...M.LEAD_IDS.map((id) => ({ label: C.LEADS[id], on: B.lead === id, act: () => change({ lead: id }, C.LEADS[id], 'lead') }))], { cls: 'two', label: 'Who plays the tune' }); }
  function pickLength(b) {
    const mine = () => saved.map((x, i) => `<div class="sv"><button data-use="${i}">${M.fmtLen(x.duration, x.frameRate)}<small>${x.frameRate} fps</small></button><button class="ib" data-del="${i}" aria-label="Remove ${M.fmtLen(x.duration, x.frameRate)}">${icon('close')}</button></div>`).join('');
    const p = ui.popover(b, `<form><label>Length<input class="field" value="${M.fmtLen(B.duration, B.frameRate)}" placeholder="1:12 or 1:12:08" inputmode="text" autocomplete="off"></label><label>Frame rate<select class="field">${M.FRAME_RATES.map((f) => `<option${f === B.frameRate ? ' selected' : ''}>${f}</option>`).join('')}</select></label><p class="hint">Minutes:seconds, or minutes:seconds:frames for an exact cut. From 0:10 to 5:00.</p><div class="line"><button class="btn main">Use it</button><button type="button" class="btn" data-savelen>Use and remember</button></div></form><div class="mine">${mine()}</div>`, { cls: 'lenp', label: 'Another length' });
    if (!p) return;
    const get = () => { const f = +$('select', p.el).value, v = M.parseTime($('input', p.el).value, f); if (!(v >= M.MIN && v <= M.MAX)) { ui.toast('Type a length from 0:10 to 5:00, like 1:12 or 1:12:08'); return null; } return { duration: M.fitLength(v, f), frameRate: f }; };
    const use = (x) => { if (!x) return; ui.closePop(true); setLength(x.duration, x.frameRate); };
    $('form', p.el).addEventListener('submit', (e) => { e.preventDefault(); use(get()); });
    p.el.addEventListener('click', (e) => {
      const x = e.target.closest('button'); if (!x) return;
      if ('savelen' in x.dataset) { const v = get(); if (!v) return; if (!saved.some((y) => Math.abs(y.duration - v.duration) < 1e-4)) { saved.push(v); M.store.set(SAVED, saved); } use(v); } else if (x.dataset.use) use(saved[+x.dataset.use]); else if (x.dataset.del) { saved.splice(+x.dataset.del, 1); M.store.set(SAVED, saved); $('.mine', p.el).innerHTML = mine(); paintBrief(); }
    });
  }

  // ------------------------------------------------------------------ setting up
  const slider = (id, label, extra) => `<div class="ctl"><div class="ctl-h"><label for="${id}">${label}</label><span class="v v-${id}"></span><button class="auto" data-auto="${id}" title="Back to auto" hidden>Auto</button></div><input type="range" id="${id}" ${extra}></div>`;
  function init(box) {
    el = box;
    restore();
    el.innerHTML = `<div class="phone-tabs seg" role="tablist"><button role="tab" data-view="track">Track</button><button role="tab" data-view="brief">Brief</button></div>
      <aside class="brief" id="brief"><div class="brief-in" data-keep="brief">
        <form class="say"><textarea rows="2" placeholder="Describe it, like “calm piano for a wedding, 1 minute, no drums”" aria-label="Describe the music" spellcheck="false"></textarea><div class="say-b"><button type="button" class="btn quiet" data-picture title="Get a new song that is built like one you have a screenshot of">${icon('picture')}Use a picture</button><button class="btn">Write it</button></div></form><p class="say-out" role="status"></p>
        <div class="ctl"><div class="ctl-h"><span class="lab">Style</span></div><button class="pickst box" aria-haspopup="dialog"></button></div>
        <div class="ctl"><div class="ctl-h"><span class="lab">Length</span></div><div class="lens"></div><p class="len-note" role="status"></p></div>
        ${slider('energy', 'Energy', 'min="1" max="10" step="1"')}${slider('bpm', 'Speed', 'min="50" max="180" step="1"')}
        <div class="picks">${['start', 'ending', 'shape', 'lead'].map((k) => `<button class="b-${k} box" aria-haspopup="menu"></button>`).join('')}</div>
        <div class="ctl"><div class="ctl-h"><label for="hit">Big moment</label><button class="auto" data-auto="hit" title="Back to auto" hidden>Auto</button></div><div class="line"><input class="field" id="hit" autocomplete="off" placeholder="Auto"><button class="btn vid-add" data-vidadd>${icon('video')}Add your video</button></div><p class="hint">The chorus, drop or climax starts exactly here. You can also drag the flag on the score.</p></div>
        <details class="more"><summary>More <small class="more-n"></small>${icon('down')}</summary>
          ${slider('intro', 'Intro length', 'min="-1" max="20" step="1"')}
          <div class="two-up"><label class="ctl"><span class="lab">Key</span><select class="field" id="key"><option value="">Auto</option>${KEYS.map((k, i) => `<option value="${i}">${k}</option>`).join('')}</select></label><label class="ctl"><span class="lab">Scale</span><select class="field" id="scale">${Object.entries(SCALES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label></div>
          <label class="check"><input type="checkbox" id="lift"><i></i><span>Lift the last chorus<small>Moves up a key for the finish</small></span></label>
          <div class="ctl"><div class="ctl-h"><span class="lab">New tracks start with</span></div><div class="parts">${M.PARTS.map((p) => `<button data-off="${p}" style="--c:var(--${p})">${M.LANES[p]}</button>`).join('')}</div></div>
          <div class="ctl"><div class="ctl-h"><label for="seed">Track number</label></div><div class="line"><input class="field" id="seed" inputmode="numeric" autocomplete="off"><button class="btn" data-seed title="A different tune with the same settings">${icon('dice')}</button></div></div>
          <p class="hint goes"></p><button class="btn quiet" data-reset>${icon('reset')}Reset the brief</button></details>
      </div><div class="brief-f"><button class="btn main wide" data-compose>${icon('create')}Compose a new track</button></div></aside><button class="fold" data-fold aria-controls="brief"></button>
      <div class="work" data-scroll><div class="start"></div><div class="desk" hidden>
        <header class="desk-h"><span class="cov"></span><div class="desk-t"><h1></h1><p></p></div><div class="desk-a"><button class="ib" data-w="undo" aria-label="Undo" title="Undo (Ctrl Z)">${icon('undo')}</button><button class="ib flip" data-w="redo" aria-label="Redo" title="Redo">${icon('undo')}</button><button class="ib" data-w="heart" aria-label="Save to library"></button><button class="ib" data-w="more" aria-label="More">${icon('more')}</button><button class="btn main" data-w="files">${icon(MG.host ? 'timeline' : 'download')}<span>${MG.host ? 'Add to timeline' : 'Download'}</span></button></div></header>
        <div class="turns"><span>Turn it into</span><div>${Object.keys(TURNS).map((k) => `<button data-turn="${k}"><i>${styleArt(k, 0)}</i>${TURNS[k]}</button>`).join('')}</div><button class="btn quiet" data-turns>All styles${icon('right')}</button></div>
        <div class="vid" hidden></div><div class="order"></div><div class="tl"></div>
        <div class="tweaks"><span>Make it</span><div></div></div>
        <div class="vers" hidden><span>Versions</span><ol></ol></div></div></div>
      <div class="dropzone" hidden><p>${icon('video')}Drop your video to score it<small>or a picture of a song to get one like it</small></p></div>`;
    row = MG.orderRow($('.order', el), { onGo: reorder, onHome: unorder, onChange: undos, fixed: filmed, where: () => (live() && player.playing ? player.position() : -1), line: () => (live() && !player.playing ? player.position() : -1), onEdge: (s, say) => tl.point(s, say) });
    tl = MG.timeline($('.tl', el), {
      onPlay: play, onSeek: seek, onGo: (s) => seek(s, false, true), onTake: newTake,
      onMix(m) { V = V.slice(); V[cur] = Object.assign({}, V[cur], { mix: m }); if (live()) now.setMix(m); else M.lib.setMix(T(), m); keep(); },
      onLoop(r) { if (r && !live()) seek(r.start); now.setLoop(r); if (r && !player.playing) player.play(); },
      onHit(s, done) { if (s == null) { settled(); draw(); return; } if (done) { settled(); change({ hit: s }, 'Big moment ' + M.fmtTenths(s), 'hit'); } else { $('#hit', el).value = M.fmtTenths(s); draft({ hit: s, extensionChain: [] }); if (MG.video) MG.video.peek(s); } },
      onCurve(c, done) { if (done == null) { settled(); draw(); } else if (done) { settled(); note = ''; edit({ curve: c }, 'Energy', 'curve'); } else draft({ curve: c }); },
      onFx: dress, onFxNew: dressNew,
      onAlone() { const t = T(); if (!t) return; if (live() && player.only && player.playing) { player.pause(); return; } player.unlock(); if (!live()) now.open(t, { mix: mix(), queue: [t], play: false, idle: true }); if (!player.fx.some((f) => f.gain)) { ui.toast('The effects are turned all the way down.'); return; } player.alone(true, !filmed()); },
      onScrub: (s) => { if (MG.video) MG.video.peek(s); },
      snap: (s, px) => (MG.video ? MG.video.snap(s, px) : s),
    });
    // ranges: rewrite the score while moving, record on release
    const slide = (id, get, label) => { const r = $('#' + id, el); r.addEventListener('input', () => { B[id] = get(+r.value); paintBrief(); draft(settle({ [id]: B[id] })); }); r.addEventListener('change', () => { settled(); change({ [id]: get(+r.value) }, label(+r.value), id); }); };
    slide('energy', (v) => v, (v) => ENERGY[v]); slide('bpm', (v) => v, (v) => v + ' BPM'); slide('intro', (v) => (v < 0 ? null : v), (v) => (v < 0 ? 'Intro: auto' : v ? `${v} s intro` : 'No intro'));
    const sel = (id, get, label) => $('#' + id, el).addEventListener('change', (e) => change({ [id]: get(e.target) }, label(e.target), id));
    sel('key', (x) => (x.value === '' ? null : +x.value), (x) => 'Key: ' + x.selectedOptions[0].text); sel('scale', (x) => x.value || null, (x) => x.selectedOptions[0].text.split(' (')[0]); sel('lift', (x) => x.checked, (x) => (x.checked ? 'Lifted finish' : 'No lift'));
    $('#hit', el).addEventListener('change', (e) => {
      const v = e.target.value.trim(), s = M.parseTime(v, B.frameRate), d = T() ? T().settings.duration : B.duration;
      if (!v) change({ hit: null }, 'Big moment: auto', 'hit'); else if (s >= 3 && s < M.lastHit(d) + 0.1) change({ hit: Math.round(s * 10) / 10, extensionChain: [] }, 'Big moment ' + M.fmtTenths(s), 'hit'); else { ui.toast(`Pick a time from 0:03 to ${M.fmt(d - 4)}`); paintBrief(); }
    });
    $('#seed', el).addEventListener('change', (e) => { const n = parseInt(e.target.value, 10); if (n >= 0 && T()) newTune(n, '#' + n); else paintBrief(); });
    $('.say', el).addEventListener('submit', (e) => { e.preventDefault(); player.unlock(); describe($('.say textarea', el).value); });
    $('.say textarea', el).value = B.say || '';
    $('.say textarea', el).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('.say', el).requestSubmit(); } });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('#hit, #seed')) e.target.blur(); });
    $('.more', el).open = !!M.store.get('bgm.more.v1', false);
    $('.more', el).addEventListener('toggle', (e) => M.store.set('bgm.more.v1', e.target.open));
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.closest('.tl, .order')) return;
      const d = b.dataset, t = T();
      if (d.view) view(d.view); else if ('fold' in d) fold(!el.classList.contains('folded')); else if ('picture' in d) MG.blueprint.open(); else if ('compose' in d) compose(); else if (d.start) { Object.assign(B, blank(), { style: d.start, flavor: d.f ? +d.f : null, duration: B.duration, frameRate: B.frameRate }); compose(); } else if (b.matches('.pickst') || d.w === 'style') pickStyle(); else if (b.matches('.b-start')) pickStart(b); else if (b.matches('.b-ending')) pickEnding(b); else if (b.matches('.b-shape')) pickShape(b); else if (b.matches('.b-lead')) pickLead(b);
      else if (d.len) setLength(+d.len, d.fps); else if ('custom' in d) pickLength(b); else if ('rewrite' in d) setLength(B.duration, B.frameRate, true);
      else if (d.auto) change({ [d.auto]: null }, { energy: 'Energy: auto', bpm: 'Speed: auto', intro: 'Intro: auto', hit: 'Big moment: auto' }[d.auto], d.auto);
      else if (d.off) { B.off = B.off.includes(d.off) ? B.off.filter((x) => x !== d.off) : B.off.concat(d.off); paintBrief(); keep(); } else if ('seed' in d) { if (t) newTune(M.randSeed()); else compose(); } else if ('reset' in d) reset();
      else if (d.turn) turnInto(d.turn); else if ('turns' in d) turn(t);
      else if (d.tweak) tweak(d.tweak); else if (d.v) choose(+d.v);
      else if (d.w === 'undo') row.undo() || undo(); else if (d.w === 'redo') row.undo(false) || undo(false); else if (d.w === 'heart') { if (!live()) M.lib.setMix(t, mix()); M.lib.isSaved(t.id) ? ui.heart(t) : (ui.heart(t), M.lib.setMix(t, mix())); } else if (d.w === 'files') ui.menu(b, ui.files(t), { label: MG.host ? 'Add to timeline' : 'Download', end: true }); else if (d.w === 'more') ui.trackMenu(b, t, { files: false, more: [{ label: 'Reset the mixer', icon: 'reset', disabled: M.plainMix(mix()), act: () => { tl.setMix(M.newMix()); V[cur].mix = M.newMix(); if (live()) now.setMix(V[cur].mix); keep(); } }, { label: 'Close this track', icon: 'close', act: close }] });
    });
    M.on('library', hearts);
    M.on('renamed', () => { const t = T(), e = t && M.lib.get(t.id); if (e && e.t.name !== t.name) { t.name = e.t.name; } if (t) $('.desk-h h1', el).textContent = t.name; });
    now.on('mix', () => { if (live() && now.mix !== mix()) { V[cur] = Object.assign({}, V[cur], { mix: M.cleanMix(now.mix) }); tl.setMix(V[cur].mix); keep(); } });
    if (MG.video) MG.video.init(el, { setLength: (d) => setLength(d, B.frameRate, true), hit: (s) => change({ hit: s, extensionChain: [] }, 'Big moment ' + M.fmtTenths(s), 'hit'), track: T, live, play, seek, tl: () => tl, duration: () => (T() ? T().settings.duration : B.duration) });
    // as many styles as fit on one line; the button at its end has all of them
    const line = $('.turns > div', el), fit = () => { const all = [...line.children]; if (!line.clientWidth) return; all.forEach((b) => { b.hidden = false; }); if (getComputedStyle(line).flexWrap === 'wrap') { const top = all[0].offsetTop; all.map((b) => b.offsetTop > top + 4).forEach((x, i) => { all[i].hidden = x; }); } };
    new ResizeObserver(fit).observe(line);
    view(M.store.get('bgm.view.v1', 'track')); fold();
  }
  function reset() { const was = Object.assign({}, B); B = Object.assign(blank(), { style: B.style, flavor: B.flavor, duration: B.duration, frameRate: B.frameRate }); paintBrief(); keep(); $('.say textarea', el).value = ''; $('.say-out', el).textContent = ''; ui.toast('Everything is back on auto for the next track', { act: { label: 'Undo', fn: () => { B = was; $('.say textarea', el).value = B.say; paintBrief(); keep(); } } }); }
  function close() { if (live()) now.clear(); row.clear(); V = []; cur = -1; B.order = null; past = []; future = []; draw(); keep(); }
  function show() {
    const p = MG.pageCode; // a track code from a link
    if (p) { MG.pageCode = null; const t = M.track(p.settings); open(t, p.mix); now.open(t, { play: false, mix: p.mix, queue: [t], idle: true }); ui.toast(`${t.name} is ready. Press play.`); }
    draw();
  }
  function key(e, k) {
    if ((e.ctrlKey || e.metaKey) && k === 'z') { row.undo(!e.shiftKey) || undo(!e.shiftKey); return true; }
    if ((e.ctrlKey || e.metaKey) && k === 'y') { row.undo(false) || undo(false); return true; }
    if (e.ctrlKey || e.metaKey || e.altKey || !T()) return false;
    if (e.code === 'Space' && !live()) { play(); return true; }
    if (/^[1-5]$/.test(k)) { tl.toggle(M.PARTS[k - 1]); return true; }
    return false;
  }
  MG.studio = { title: 'Create', init, show, key, open, compose, fromForm, fit, turn, renew, canRenew, addFx, addStack, pickStyle, artOf: styleArt, describe(q) { ui.go('create'); setTimeout(() => describe(q), 0); }, get track() { return T(); }, get brief() { return B; }, get versions() { return V; }, get mix() { return mix(); }, undo };
})();
