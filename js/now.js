/* What is playing, for the whole site: one player, the queue behind it, and each track's own mix.
   The track, the spot and the queue are remembered, so a refresh picks up where you were. */
(function () {
  'use strict';
  const MG = window.MG, M = MG.model, player = new MG.Player();
  const KEY = 'bgm.now.v1', QUEUE = 'bgm.queue.v1';
  const ears = {}, on = (ev, fn) => { (ears[ev] = ears[ev] || []).push(fn); }, emit = (ev) => (ears[ev] || []).forEach((fn) => fn());
  let track = null, mix = M.newMix(), queue = [], loop = 'off', counted = '', quiet = 0, round = 0, rest = false;

  player.volume = M.int(localStorage.getItem('bgm.volume'), 0, 100, 80) / 100;

  /** The mix of any track: the one that is playing, the one open in Create (played or not), or as the library knows it. */
  const keptMix = (id) => (MG.studio && MG.studio.track && MG.studio.track.id === id ? M.cleanMix(MG.studio.mix) : M.lib.mixOf(id));
  const mixOf = (id) => (track && track.id === id ? mix : keptMix(id));

  /** Load a track. o: play (default true), queue, at (seconds), keep (a new version takes over at the same spot), mix, idle (don't record yet). */
  function open(t, o = {}) {
    const before = player.tape;
    if (o.play !== false) player.unlock();
    track = t;
    mix = o.mix ? M.cleanMix(o.mix) : keptMix(t.id);
    if (o.queue) { queue = o.queue.slice(0, 200); M.soon('queue', () => M.visit.set(QUEUE, near().map(M.slim)), 600); }
    const tape = M.tape(t.settings, mix);
    if (o.keep && before) tape.adopt(before);
    player.load(tape, M.gains(mix), { keep: o.keep, at: o.at, idle: o.idle, holes: M.holes(mix, tape.song), fx: MG.fxSong.clips(mix.fx, tape.song, mix.fxv) });
    rest = !!o.idle; effects();
    if (!o.keep) setLoop(loop === 'track' ? 'track' : 'off'); else if (loop === 'section' && !player.loop) loop = 'off'; else if (loop === 'track') setLoop('track');
    if (o.play !== false && !player.playing) player.play();
    emit('track'); remember();
  }
  /** Other instruments were turned on or off: that lane is recorded again, and takes over as soon as it is there. The rest plays on. */
  const GAP = 600; // ms. Several presses in a row are recorded in one go: the first at once, the others when the last one is that long ago
  let later = 0, pressed = -1e9;
  function sift() {
    clearTimeout(later);
    const id = M.tapeId(track.settings, mix);
    if (id === player.tape.id) return;
    const now = performance.now(), row = now - pressed < GAP + 100; pressed = now;
    if (row && player.playing && !MG.tape.done(id)) later = setTimeout(change, GAP); else change();
  }
  function change() {
    if (!track || !player.tape) return;
    const tape = M.tape(track.settings, mix), was = player.tape;
    if (tape === was) return;
    player.load(tape, M.gains(mix), { keep: true, idle: rest, holes: M.holes(mix, tape.song), fx: MG.fxSong.clips(mix.fx, tape.song, mix.fxv) });
    effects();
  }
  /** Gives the player the sound effects of the track and has the missing ones made. After a refresh that waits until play is pressed. */
  function effects() {
    const tape = player.tape; if (!tape) return;
    const list = MG.fxSong.clips(mix.fx, tape.song, mix.fxv), mine = ++round, put = () => { if (mine === round && player.tape === tape) { player.setFx(list, MG.fxSong.duck(list, tape.duration)); emit('fx'); } };
    put();
    if (!rest) for (const f of list) if (!f.x) MG.desk.get(f.spec).then((x) => { f.set(x); put(); }, (e) => console.error(e));
  }
  const near = () => { const i = Math.max(0, place()); return queue.slice(Math.max(0, i - 15), i + 45); };
  const place = () => (track ? queue.findIndex((t) => t.id === track.id) : -1);
  /** Play a track, or pause it if it is the one playing. */
  function toggle(t, o) {
    if (!t || (track && t.id === track.id && player.loaded)) { player.unlock(); if (o && o.queue) queue = o.queue.slice(0, 200); player.toggle(); } else open(t, o);
  }
  function step(d) {
    if (d < 0 && player.position() > 3) { player.seek(0); return true; }
    const i = place(), t = queue[i + d];
    if (!t || i + d < 0) { if (d < 0) player.seek(0); return false; }
    open(t, { play: true });
    return true;
  }
  /** 'off', 'track', or a stretch {start, end} of it. */
  function setLoop(mode) {
    if (mode && mode.end) { loop = 'section'; player.setLoop(mode); } else { loop = mode === 'track' ? 'track' : 'off'; player.setLoop(loop === 'track' ? { start: 0, end: player.duration } : null); }
    emit('loop'); remember();
  }
  function setMix(next) {
    const sound = () => JSON.stringify([mix.fxv, mix.fx], (k, v) => (k === 'l' ? undefined : v)), was = sound(); // on another layer it sounds the same
    mix = M.cleanMix(next);
    M.gains(mix).forEach((g, i) => player.setLevel(i, g));
    if (player.tape) player.setHoles(M.holes(mix, player.tape.song));
    if (track && player.tape) sift();
    if (sound() !== was) { rest = false; effects(); }
    if (track) M.lib.setMix(track, mix);
    emit('mix'); remember();
  }
  function setVolume(v) { player.setVolume(M.clamp(v, 0, 1)); try { localStorage.setItem('bgm.volume', Math.round(v * 100)); } catch (e) { /* storage unavailable */ } emit('volume'); }

  // ------------------------------------------------------------------ remembered between visits
  const save = () => { if (track) M.store.set(KEY, { t: M.slim(track), mix, at: Math.round(player.position() * 10) / 10, loop: loop === 'track' ? 'track' : 'off' }); else M.store.drop(KEY); };
  const remember = () => M.soon('now', save, 400);
  // the exact spot, when the page closes or goes to the background, where a phone may end it without a word
  const leave = () => { if (track) save(); };
  addEventListener('pagehide', leave); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leave(); });
  /** Puts back the last track, ready to play from the same spot. Nothing is recorded until play is pressed. */
  function restore() {
    const was = M.store.get(KEY, null), t = was && M.revive(was.t);
    if (!t) return;
    loop = was.loop === 'track' ? 'track' : 'off';
    counted = t.id;
    open(t, { play: false, at: was.at || 0, mix: was.mix, idle: true });
    M.lend(QUEUE);
    setTimeout(() => { if (!queue.length) queue = M.visit.get(QUEUE, []).map(M.revive).filter(Boolean); if (!queue.length) queue = around(); emit('queue'); }, 60);
  }
  /** On a new visit the list the track was played from is not known any more: it goes on with the library, or with the site's own tracks. */
  function around() {
    if (!track) return [];
    for (const list of [() => M.lib.saved().map((e) => e.t), () => M.lib.downloaded().map((e) => e.t), M.catalogue]) { const l = list(), i = l.findIndex((t) => t.id === track.id); if (i >= 0 && l.length > 1) return l.slice(Math.max(0, i - 15), i + 185); }
    return [track];
  }
  function clear() { player.unload(); track = null; queue = []; M.store.drop(KEY); M.visit.drop(QUEUE); emit('track'); }

  // ------------------------------------------------------------------ playing on
  player.on('play', () => { if (rest) { rest = false; effects(); } if (track && counted !== track.id) { counted = track.id; M.lib.played(track, mix); } });
  player.on('ended', () => { counted = ''; if (loop === 'off') step(1); });
  player.on('state', () => { emit('state'); remember(); });
  player.on('error', () => emit('error'));
  player.on('tape', () => { emit('tape'); if (player.tape && player.tape.done) ahead(); });
  setInterval(() => { if (player.playing) remember(); }, 3000);
  let still = 0; // how often in a row nothing was playing or being recorded: then most of the memory is given back
  setInterval(() => { still = player.playing || (player.tape && player.tape.running) ? 0 : still + 1; if (still === 2) MG.tape.rest(); else if (still === 9) MG.tape.rest(true); }, 20000);
  /** While a track plays and nothing is left to record, get the first seconds of the next one ready. */
  function ahead() {
    const t = queue[place() + 1];
    if (M.TOUCH || !t || !player.playing || quiet === t.id || MG.tape.has(t.id)) return;
    quiet = t.id;
    const tape = M.tape(t.settings, keptMix(t.id)), off = tape.on(() => { if (tape.ready(0) > 3.9 || tape.done) { off(); if (player.tape !== tape) tape.rest(); } });
    tape.aim(0);
  }
  /** The mouse rests on a track: record its first seconds, so that it starts at once when it is played.
      While the current track is still being recorded, only the instruments are fetched. */
  let warmed = '';
  function warm(t) {
    if (!t || warmed === t.id || MG.tape.has(t.id)) return;
    warmed = t.id;
    if (player.playing && player.tape && !player.tape.done) { const x = M.song(t.settings); MG.audio.prepare(x, 0, 4).catch(() => {}).then(() => MG.audio.release(x)); } else MG.tape.lead(t.id, () => M.song(t.settings));
  }

  // ------------------------------------------------------------------ the keyboard's media keys and the lock screen
  const ms = navigator.mediaSession;
  if (ms && window.MediaMetadata) {
    const act = (k, fn) => { try { ms.setActionHandler(k, fn); } catch (e) { /* not supported here */ } };
    act('play', () => player.play()); act('pause', () => player.pause()); act('nexttrack', () => step(1)); act('previoustrack', () => step(-1));
    act('seekto', (e) => player.seek(e.seekTime)); act('seekbackward', () => player.seek(player.position() - 10)); act('seekforward', () => player.seek(player.position() + 10));
    on('track', () => {
      if (!track) { ms.metadata = null; return; }
      const t = track, img = new Image();
      ms.metadata = new MediaMetadata({ title: t.name, artist: t.styleName, album: 'BGM Studio' });
      img.onload = () => {
        const cv = document.createElement('canvas'); cv.width = cv.height = 256; cv.getContext('2d').drawImage(img, 0, 0, 256, 256);
        try { if (track === t) ms.metadata = new MediaMetadata({ title: t.name, artist: t.styleName, album: 'BGM Studio', artwork: [{ src: cv.toDataURL('image/png'), sizes: '256x256', type: 'image/png' }] }); } catch (e) { /* the text alone is fine */ }
      };
      img.src = 'data:image/svg+xml,' + encodeURIComponent(MG.cover.art(t.art).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" '));
    });
    on('state', () => { ms.playbackState = !track ? 'none' : player.playing ? 'playing' : 'paused'; });
  }

  MG.now = {
    player, on, open, toggle, step, setLoop, setMix, mixOf, setVolume, restore, clear, warm, effects,
    is: (id) => !!track && track.id === id,
    get track() { return track; }, get mix() { return mix; }, get queue() { return queue; }, get loop() { return loop; },
    get upNext() { return queue.slice(place() + 1); },
    canStep: (d) => { const i = place(); return i >= 0 && !!queue[i + d]; },
  };
})();
